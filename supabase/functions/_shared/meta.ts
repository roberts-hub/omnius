// SPECTRE · Conversions API de Meta (lo comparten las funciones meta-evento y meta-capi).
// Solo arma y manda eventos; nunca escribe el token ni datos personales en los logs.
// Docs: https://developers.facebook.com/docs/marketing-api/conversions-api

// versión fija de la Graph API (v26.0: julio 2026). Cambiarla a mano cuando Meta anuncie su retiro.
export const GRAPH_VERSION = "v26.0";

export type Edicion = "full" | "luts";
export const CONTENIDO: Record<Edicion, string> = { full: "spectre-full-system", luts: "spectre-lut-pack" };
// precio de lista en USD (lo que se muestra en /get); el value real de una compra sale de Stripe (amount_total)
export const PRECIO_USD: Record<Edicion, number> = { full: 98, luts: 49 };

// Unión Europea + EEE + Reino Unido + Suiza: ahí Meta solo recibe datos de quien aceptó el aviso de cookies
export const PAISES_CONSENTIMIENTO = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH",
]);

export async function sha256(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", datos))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const normalizarCorreo = (c: unknown) => String(c ?? "").trim().toLowerCase();

export type DatosEvento = {
  nombre: "InitiateCheckout" | "Purchase";
  eventId: string;
  url: string;
  edicion: Edicion;
  value: number;
  currency: string;
  tiempo?: number; // segundos unix; por defecto ahora
  correo?: string | null;
  pais?: string | null;
  ip?: string | null;
  ua?: string | null;
  fbp?: string | null;
  fbc?: string | null;
};

// arma un evento con el formato de la Conversions API (correo y país van normalizados y con SHA-256)
export async function armarEvento(d: DatosEvento) {
  const user_data: Record<string, unknown> = {};
  const correo = normalizarCorreo(d.correo);
  if (correo.includes("@")) user_data.em = [await sha256(correo)];
  const pais = String(d.pais ?? "").trim().toLowerCase();
  if (/^[a-z]{2}$/.test(pais)) user_data.country = [await sha256(pais)];
  if (d.ip) user_data.client_ip_address = d.ip;
  if (d.ua) user_data.client_user_agent = d.ua;
  if (d.fbp) user_data.fbp = d.fbp;
  if (d.fbc) user_data.fbc = d.fbc;
  return {
    event_name: d.nombre,
    event_time: d.tiempo ?? Math.floor(Date.now() / 1000),
    event_id: d.eventId,
    action_source: "website",
    event_source_url: d.url,
    user_data,
    custom_data: {
      value: Math.round(d.value * 100) / 100,
      currency: d.currency.toUpperCase(),
      content_ids: [CONTENIDO[d.edicion]],
      content_type: "product",
      num_items: 1,
    },
  };
}

export type Config = { pixel: string; token: string; codigoPrueba?: string };
export const configDesdeEntorno = (): Config | null => {
  const pixel = (Deno.env.get("META_PIXEL_ID") ?? "").trim();
  const token = (Deno.env.get("META_CAPI_TOKEN") ?? "").trim();
  if (!/^\d{5,25}$/.test(pixel) || !token) return null; // sin variables = apagado
  return { pixel, token, codigoPrueba: (Deno.env.get("META_TEST_EVENT_CODE") ?? "").trim() || undefined };
};

// manda a Meta; nunca lanza error: devuelve {ok, error} con un texto corto (sin token ni datos personales)
export async function enviarAMeta(eventos: unknown[], cfg: Config, fetchFn: typeof fetch = fetch): Promise<{ ok: boolean; error?: string }> {
  const cuerpo: Record<string, unknown> = { data: eventos, access_token: cfg.token };
  if (cfg.codigoPrueba) cuerpo.test_event_code = cfg.codigoPrueba;
  try {
    const r = await fetchFn(`https://graph.facebook.com/${GRAPH_VERSION}/${cfg.pixel}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) return { ok: true };
    let detalle = "";
    try {
      const j = await r.json();
      detalle = [j?.error?.code, j?.error?.error_subcode, j?.error?.message].filter(Boolean).join(" ");
    } catch (_) { /* sin cuerpo JSON */ }
    return { ok: false, error: `HTTP ${r.status} ${detalle}`.slice(0, 280) };
  } catch (e) {
    return { ok: false, error: String((e as Error)?.name || e).slice(0, 280) };
  }
}
