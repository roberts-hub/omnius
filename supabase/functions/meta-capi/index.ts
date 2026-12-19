// SPECTRE · Purchase a Meta por la Conversions API (Supabase Edge Function, Deno).
//
// La llama SOLO stripe-webhook, después de registrar la compra (cabecera x-meta-token = secreto META_INTERNO).
// Nunca afecta la compra: el webhook no espera su respuesta. Esta función:
//   1. Arma el event_id "purchase_<id de la sesión de Stripe>" (el mismo que manda la página /gracias → Meta deduplica).
//   2. Lo anota en meta_eventos_enviados; si ya estaba (Stripe repitió el evento), no manda nada.
//   3. Busca la visita (cookies _fbp/_fbc, IP, navegador, página) por el id "m_…" que viajó en client_reference_id.
//   4. Manda Purchase con value = amount_total / 100 y la moneda de la sesión, y anota si Meta lo aceptó.
// Europa (UE/EEE/Reino Unido/Suiza): si no hay visita (no aceptó el aviso de cookies), no se manda nada.
//
// Secretos: META_INTERNO, META_PIXEL_ID, META_CAPI_TOKEN, META_TEST_EVENT_CODE (opcional), SITIO.
// Sin META_PIXEL_ID o META_CAPI_TOKEN no hace nada (apagado). Se despliega con --no-verify-jwt.
import { armarEvento, configDesdeEntorno, enviarAMeta, PAISES_CONSENTIMIENTO, type Edicion } from "../_shared/meta.ts";
import { separarReferencia } from "../_shared/referencia.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SERVICIO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const INTERNO = Deno.env.get("META_INTERNO") ?? "";
const SITIO = Deno.env.get("SITIO") ?? "https://spectrecolor.com";

const responder = (estado: number, texto: string) => new Response(texto, { status: estado });
const igual = (a: string, b: string) => {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
async function sb(ruta: string, opciones: RequestInit = {}) {
  const r = await fetch(URL_SB + ruta, { ...opciones, headers: { apikey: SERVICIO, Authorization: "Bearer " + SERVICIO, "Content-Type": "application/json", ...(opciones.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta.split("?")[0]} ${r.status}`);
  return t ? JSON.parse(t) : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return responder(405, "solo POST");
  if (!INTERNO || !igual(req.headers.get("x-meta-token") ?? "", INTERNO)) return responder(401, "sin acceso");
  const cfg = configDesdeEntorno();
  if (!cfg) return responder(200, "meta apagado");

  let s: any;
  try { s = JSON.parse(await req.text()); } catch (_) { return responder(400, "cuerpo inválido"); }
  const id = String(s?.id ?? "");
  const edicion = s?.edicion as Edicion;
  if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(id) || (edicion !== "full" && edicion !== "luts")) return responder(400, "datos inválidos");
  if (typeof s.amount_total !== "number" || !/^[a-z]{3}$/i.test(String(s.currency ?? ""))) return responder(400, "sin monto");

  try {
    const { visita } = separarReferencia(s.referencia);
    const v = visita ? ((await sb(`/rest/v1/meta_visitas?id=eq.${encodeURIComponent(visita)}&select=fbp,fbc,ip,ua,url`)) ?? [])[0] : null;
    const pais = String(s.country ?? "").toUpperCase();
    if (!v && PAISES_CONSENTIMIENTO.has(pais)) {
      console.log("Purchase no enviado: Europa sin permiso de cookies", id.slice(0, 14));
      return responder(200, "sin permiso (Europa)");
    }

    const eventId = "purchase_" + id;
    // idempotencia: solo el primero que logra anotar el event_id manda el evento
    const nuevo = await sb("/rest/v1/meta_eventos_enviados?on_conflict=event_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ event_id: eventId, evento: "Purchase" }),
    });
    if (!nuevo?.length) return responder(200, "ya enviado");

    const evento = await armarEvento({
      nombre: "Purchase",
      eventId,
      url: v?.url || SITIO + "/get",
      edicion,
      value: s.amount_total / 100,
      currency: String(s.currency),
      correo: s.email,
      pais,
      ip: v?.ip,
      ua: v?.ua,
      fbp: v?.fbp,
      fbc: v?.fbc,
    });
    const r = await enviarAMeta([evento], cfg);
    await sb(`/rest/v1/meta_eventos_enviados?event_id=eq.${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      body: JSON.stringify({ ok: r.ok, error: r.error ?? null }),
    });
    if (!r.ok) console.error("Meta rechazó Purchase", id.slice(0, 14), r.error);
    else console.log("Purchase enviado a Meta", id.slice(0, 14), visita ? "con visita" : "sin visita");
    return responder(200, r.ok ? "enviado" : "Meta rechazó");
  } catch (e) {
    console.error("meta-capi falló", String(e).slice(0, 200));
    return responder(200, "error anotado");
  }
});
