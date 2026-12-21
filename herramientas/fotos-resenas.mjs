// SPECTRE · fotos de perfil de Instagram para los reviews de compradores publicados (las corre la tarea de cada hora).
// Para cada review publicado con Instagram sin foto (o con foto de hace más de 30 días): baja la foto pública del perfil
// (la misma que usa herramientas/avatar-instagram.sh), la reduce a 96 px y la guarda en public.resenas_fotos.
// Si Instagram no la da, no pasa nada: la tarjeta muestra las iniciales y se vuelve a intentar a la hora siguiente.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRIV = (f) => join(RAIZ, "privado", f);
const { ref } = JSON.parse(readFileSync(PRIV("supabase.json"), "utf8"));
const token = readFileSync(PRIV("supabase-token.txt"), "utf8").trim();
const ks = await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: { Authorization: "Bearer " + token } })).json();
const servicio = ks.find((k) => k.name === "service_role")?.api_key;
if (!servicio) { console.log("✗ fotos de reviews: no se pudo leer la llave de servicio"); process.exit(1); }
const H = { apikey: servicio, Authorization: "Bearer " + servicio, "Content-Type": "application/json" };
const base = `https://${ref}.supabase.co/rest/v1`;

const r = await fetch(`${base}/rpc/resenas_sin_foto`, { method: "POST", headers: H, body: "{}" });
if (!r.ok) { console.log("✗ fotos de reviews:", r.status); process.exit(1); }
const pendientes = (await r.json()).map((x) => (typeof x === "string" ? x : Object.values(x)[0])).filter((u) => /^[a-z0-9._]{1,30}$/.test(u));
if (!pendientes.length) { console.log("✓ fotos de reviews: nada pendiente"); process.exit(0); }

const tmp = mkdtempSync(join(tmpdir(), "spectre-fotos-"));
let listas = 0;
try {
  for (const u of pendientes) {
    try {
      const html = await (await fetch(`https://www.instagram.com/${u}/`, { headers: { "User-Agent": "facebookexternalhit/1.1" }, signal: AbortSignal.timeout(20000) })).text();
      const m = html.match(/<meta property="og:image" content="([^"]+)"/);
      if (!m) { console.log(`  @${u}: Instagram no dio la foto (se reintenta la próxima hora)`); continue; }
      const url = m[1].replace(/&amp;/g, "&");
      if (!/^https:\/\/[a-z0-9.-]+\.(cdninstagram\.com|fbcdn\.net)\//.test(url)) { console.log(`  @${u}: link de foto inesperado, se omite`); continue; }
      const img = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(20000) })).arrayBuffer());
      const archivo = join(tmp, u.replace(/\./g, "_") + ".jpg");
      writeFileSync(archivo, img);
      execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "80", "-Z", "96", archivo, "--out", archivo], { stdio: "ignore" });
      const foto = "data:image/jpeg;base64," + readFileSync(archivo).toString("base64");
      const g = await fetch(`${base}/resenas_fotos?on_conflict=instagram`, {
        method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ instagram: u, foto, actualizada: new Date().toISOString() }),
      });
      if (g.ok) { listas++; console.log(`  @${u}: foto lista`); } else console.log(`  @${u}: no se guardó (${g.status})`);
    } catch (e) { console.log(`  @${u}: falló (${e.message})`); }
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(`✓ fotos de reviews: ${listas} de ${pendientes.length}`);
