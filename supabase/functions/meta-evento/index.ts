// SPECTRE · lado servidor del Meta Pixel (Supabase Edge Function, Deno). Pública: la llama el navegador.
//
// POST (cuerpo texto/JSON, lo manda navigator.sendBeacon al hacer clic en "comprar"):
//   {tipo:"checkout", event_id:"ic_…", visita:"m_…", fbp, fbc, url, edicion:"full"|"luts"}
//   → guarda la visita en meta_visitas (más la IP y el navegador que ve este servidor) para que el Purchase del
//     webhook la encuentre, y manda InitiateCheckout por la Conversions API con el MISMO event_id que el navegador.
// GET ?sesion=cs_… → {value, currency, content_id} de esa compra (para el Purchase de la página /gracias). Nada más:
//   ni correo ni nombre. Solo compras de las últimas 48 h.
//
// Secretos: META_PIXEL_ID, META_CAPI_TOKEN, META_TEST_EVENT_CODE (opcional). Sin pixel/token la visita se guarda
// igual pero no se manda nada a Meta. META_ORIGENES (opcional, separados por coma): orígenes extra permitidos para
// probar en local (por ejemplo http://localhost:4181). Se despliega con --no-verify-jwt.
import { armarEvento, configDesdeEntorno, CONTENIDO, enviarAMeta, PRECIO_USD, type Edicion } from "../_shared/meta.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SERVICIO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ORIGENES = new Set(["https://spectrecolor.com", "https://www.spectrecolor.com",
  ...(Deno.env.get("META_ORIGENES") ?? "").split(",").map((x) => x.trim()).filter(Boolean)]);
const MAX_CUERPO = 4096;

const cors = (origen: string | null) => ({
  "Access-Control-Allow-Origin": origen && ORIGENES.has(origen) ? origen : "https://spectrecolor.com",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  Vary: "Origin",
});
const responder = (estado: number, datos: unknown, origen: string | null) =>
  new Response(datos === null ? null : JSON.stringify(datos), { status: estado, headers: { ...cors(origen), "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function sb(ruta: string, opciones: RequestInit = {}) {
  const r = await fetch(URL_SB + ruta, { ...opciones, headers: { apikey: SERVICIO, Authorization: "Bearer " + SERVICIO, "Content-Type": "application/json", ...(opciones.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta.split("?")[0]} ${r.status}`);
  return t ? JSON.parse(t) : null;
}

const texto = (x: unknown, max: number, patron?: RegExp) => {
  const s = String(x ?? "").trim();
  if (!s || s.length > max || (patron && !patron.test(s))) return null;
  return s;
};
// IP real del visitante (Supabase pone la del cliente primero en x-forwarded-for)
const ipDe = (req: Request) => texto((req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0], 64, /^[0-9a-fA-F:.]+$/);

async function checkout(req: Request, origen: string | null) {
  const crudo = await req.text();
  if (crudo.length > MAX_CUERPO) return responder(413, { error: "muy grande" }, origen);
  let d: any;
  try { d = JSON.parse(crudo); } catch (_) { return responder(400, { error: "cuerpo inválido" }, origen); }
  const eventId = texto(d?.event_id, 60, /^ic_[A-Za-z0-9]{8,40}$/);
  const visita = texto(d?.visita, 45, /^m_[A-Za-z0-9]{8,40}$/);
  const edicion: Edicion | null = d?.edicion === "luts" ? "luts" : d?.edicion === "full" ? "full" : null;
  const url = texto(d?.url, 500, /^https?:\/\//);
  if (!eventId || !visita || !edicion || !url) return responder(400, { error: "datos inválidos" }, origen);
  try {
    if (!ORIGENES.has(new URL(url).origin)) return responder(400, { error: "página ajena" }, origen);
  } catch (_) { return responder(400, { error: "url inválida" }, origen); }
  const fila = {
    id: visita,
    fbp: texto(d?.fbp, 200, /^fb\.\d\.\d+\.[\w.-]+$/),
    fbc: texto(d?.fbc, 500, /^fb\.\d\.\d+\.[\w.-]+$/),
    ip: ipDe(req),
    ua: texto(req.headers.get("user-agent"), 500),
    url,
    edicion,
    creada: new Date().toISOString(),
  };
  await sb("/rest/v1/meta_visitas?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(fila) });
  // de vez en cuando se borran las visitas de más de 30 días
  if (Math.random() < 0.02) {
    const limite = new Date(Date.now() - 30 * 864e5).toISOString();
    sb(`/rest/v1/meta_visitas?creada=lt.${limite}`, { method: "DELETE" }).catch((e) => console.error("limpieza", String(e)));
  }

  const cfg = configDesdeEntorno();
  if (!cfg) return responder(204, null, origen);
  const nuevo = await sb("/rest/v1/meta_eventos_enviados?on_conflict=event_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ event_id: eventId, evento: "InitiateCheckout" }),
  });
  if (!nuevo?.length) return responder(204, null, origen);
  const evento = await armarEvento({
    nombre: "InitiateCheckout", eventId, url, edicion, value: PRECIO_USD[edicion], currency: "USD",
    ip: fila.ip, ua: fila.ua, fbp: fila.fbp, fbc: fila.fbc,
  });
  const r = await enviarAMeta([evento], cfg);
  await sb(`/rest/v1/meta_eventos_enviados?event_id=eq.${encodeURIComponent(eventId)}`, { method: "PATCH", body: JSON.stringify({ ok: r.ok, error: r.error ?? null }) });
  if (!r.ok) console.error("Meta rechazó InitiateCheckout", r.error);
  return responder(204, null, origen);
}

async function compra(url: URL, origen: string | null) {
  const sesion = texto(url.searchParams.get("sesion"), 220, /^cs_(live|test)_[A-Za-z0-9]{10,200}$/);
  if (!sesion) return responder(400, { error: "sesión inválida" }, origen);
  const desde = new Date(Date.now() - 48 * 36e5).toISOString();
  const filas = await sb(`/rest/v1/compras?stripe_session=eq.${encodeURIComponent(sesion)}&creada=gte.${desde}&select=monto,moneda,edicion&limit=1`);
  const c = filas?.[0];
  if (!c || c.monto === null || !c.moneda) return responder(404, { error: "todavía no" }, origen);
  const edicion: Edicion = c.edicion === "luts" ? "luts" : "full";
  return responder(200, { value: Number(c.monto), currency: String(c.moneda).toUpperCase(), content_id: CONTENIDO[edicion], edicion }, origen);
}

Deno.serve(async (req) => {
  const origen = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origen) });
  // si el navegador dice de dónde viene, tiene que ser el sitio (los beacons y fetch siempre mandan Origin)
  if (origen && !ORIGENES.has(origen)) return responder(403, { error: "origen no permitido" }, origen);
  try {
    if (req.method === "POST") return await checkout(req, origen);
    if (req.method === "GET") return await compra(new URL(req.url), origen);
    return responder(405, { error: "método" }, origen);
  } catch (e) {
    console.error("meta-evento falló", String(e).slice(0, 200));
    return responder(500, { error: "error" }, origen);
  }
});
