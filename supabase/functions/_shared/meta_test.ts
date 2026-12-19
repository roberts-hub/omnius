// Pruebas locales (sin red ni producción): npx --yes deno test supabase/functions/_shared/
import { assert, assertEquals } from "jsr:@std/assert@1";
import { armarEvento, enviarAMeta, GRAPH_VERSION, sha256 } from "./meta.ts";
import { cuentaDeReferencia, separarReferencia } from "./referencia.ts";

Deno.test("upgrade: el id de la cuenta sale limpio (igual que hoy, y también si trajera __m_)", () => {
  const uuid = "0a31069a-acef-42fc-883d-b91e0b0844ea";
  const esUuid = (x: string) => /^[0-9a-f-]{36}$/i.test(x); // el mismo filtro que usa registrarUpgrade
  assertEquals(cuentaDeReferencia(uuid), uuid);
  assertEquals(cuentaDeReferencia(uuid + "__m_abc"), uuid);
  assert(esUuid(cuentaDeReferencia(uuid + "__m_Ab12Cd34Ef56")));
  assertEquals(cuentaDeReferencia(null), "");
  assertEquals(cuentaDeReferencia("src_ig"), "src_ig"); // no es uuid → el webhook busca por correo, como hoy
});

// el criterio de origen que el webhook usaba ANTES de Meta (para comparar que nada cambia)
const origenViejo = (ref: unknown) => /^src_[a-z0-9_-]{1,120}$/i.test(String(ref || "")) ? String(ref).slice(4) : null;

Deno.test("client_reference_id: el origen sale igual que antes en todos los formatos de siempre", () => {
  for (const ref of ["src_youtube_video_masterclass", "src_instagram", "src_google_auto", "src_chatgptcom", null, "", undefined,
    "0a31069a-acef-42fc-883d-b91e0b0844ea", "src_" + "a".repeat(120), "src_" + "a".repeat(121), "algo raro"]) {
    assertEquals(separarReferencia(ref).origen, origenViejo(ref), String(ref));
    assertEquals(separarReferencia(ref).visita, null, String(ref));
  }
});

Deno.test("client_reference_id: con visita de Meta", () => {
  assertEquals(separarReferencia("src_youtube_video_masterclass__m_Ab12Cd34Ef56"), { origen: "youtube_video_masterclass", visita: "m_Ab12Cd34Ef56" });
  assertEquals(separarReferencia("m_Ab12Cd34Ef56"), { origen: null, visita: "m_Ab12Cd34Ef56" });
  assertEquals(separarReferencia("src_ig__m_corto").visita, null); // visita demasiado corta: se ignora
  assertEquals(separarReferencia("src_ig__m_corto").origen, "ig");
});

Deno.test("Purchase: value, moneda, contenido y datos con hash", async () => {
  const e = await armarEvento({
    nombre: "Purchase", eventId: "purchase_cs_live_abc123", url: "https://spectrecolor.com/get", edicion: "full",
    value: 71960 / 100, currency: "mxn", correo: "  Alex.Flores.1@iCloud.com ", pais: "MX", ip: "1.2.3.4", ua: "UA",
    fbp: "fb.1.1700000000000.123", fbc: "fb.1.1700000000000.IwAR",
  });
  assertEquals(e.event_name, "Purchase");
  assertEquals(e.event_id, "purchase_cs_live_abc123");
  assertEquals(e.action_source, "website");
  assertEquals(e.custom_data, { value: 719.6, currency: "MXN", content_ids: ["spectre-full-system"], content_type: "product", num_items: 1 });
  assertEquals(e.user_data.em, [await sha256("alex.flores.1@icloud.com")]);
  assertEquals(e.user_data.country, [await sha256("mx")]);
  assertEquals(e.user_data.client_ip_address, "1.2.3.4");
  assertEquals(e.user_data.fbp, "fb.1.1700000000000.123");
  // hash conocido de "test@example.com"
  assertEquals(await sha256("test@example.com"), "973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b");
});

Deno.test("LUT Pack sin correo ni cookies: no inventa datos", async () => {
  const e = await armarEvento({ nombre: "InitiateCheckout", eventId: "ic_abcdefgh", url: "https://spectrecolor.com/get", edicion: "luts", value: 49, currency: "USD" });
  assertEquals(e.custom_data.content_ids, ["spectre-lut-pack"]);
  assertEquals(e.user_data, {});
});

Deno.test("enviarAMeta: versión fija, código de prueba y errores sin lanzar", async () => {
  let llamada: any = null;
  const falso = (async (url: string, init: RequestInit) => {
    llamada = { url, cuerpo: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ error: { code: 190, message: "Invalid OAuth access token" } }), { status: 400 });
  }) as unknown as typeof fetch;
  const r = await enviarAMeta([{ a: 1 }], { pixel: "123456789", token: "SECRETO", codigoPrueba: "TEST123" }, falso);
  assertEquals(llamada.url, `https://graph.facebook.com/${GRAPH_VERSION}/123456789/events`);
  assertEquals(llamada.cuerpo.test_event_code, "TEST123");
  assertEquals(r.ok, false);
  assert(r.error?.includes("190"));
  assert(!r.error?.includes("SECRETO"), "el error nunca lleva el token");
  const caido = (async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
  assertEquals((await enviarAMeta([], { pixel: "1", token: "x" }, caido)).ok, false);
});
