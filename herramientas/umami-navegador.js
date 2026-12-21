// SPECTRE · lee las métricas de Umami desde la sesión ya abierta en cloud.umami.is (sin plan Pro).
// Se ejecuta DENTRO de la página https://cloud.umami.is (Playwright: browser_evaluate con este texto como función).
// Devuelve {trafico, paginas, fuentes, paises, dispositivos, ciudades, navegadores, sistemas, eventos, compras_umami, en_vivo}; herramientas/metricas.mjs --desde <archivo> lo guarda.
async () => {
  const SITIO = "add40efe-f309-476f-95a6-6367262a4434", ZONA = "America/Mexico_City", DIAS = 120;
  const INICIO = "2026-10-22T22:45:00Z"; // lanzamiento (día AAAA-MM-DD o momento exacto ISO): nada de antes cuenta. Mismo valor que privado/metricas-inicio.txt
  const INICIO_MS = Date.parse(INICIO.includes("T") ? INICIO : INICIO + "T06:00:00Z");
  if (INICIO_MS > Date.now()) return { trafico: [], eventos: [], paginas: [], fuentes: [], paises: [], dispositivos: [], ciudades: [], navegadores: [], sistemas: [], compras_umami: [], en_vivo: [] };
  const tok = (localStorage.getItem("umami.auth") || "").replace(/^"|"$/g, "");
  const fin = Date.now(), inicio = Math.max(fin - DIAS * 864e5, INICIO_MS), ini30 = Math.max(fin - 30 * 864e5, INICIO_MS);
  const u = async (ruta, extra = {}, desde = inicio) => {
    const q = new URLSearchParams({ startAt: String(desde), endAt: String(fin), timezone: ZONA, ...extra });
    const r = await fetch(`/api/websites/${SITIO}${ruta}?${q}`, { headers: { Authorization: "Bearer " + tok } });
    if (!r.ok) throw new Error(`${ruta} ${r.status}`);
    return r.json();
  };
  const m30 = async (tipo, alterno) => { try { return await u("/metrics", { type: tipo, limit: "50" }, ini30); } catch (e) { if (alterno) return u("/metrics", { type: alterno, limit: "50" }, ini30); throw e; } };
  const pv = await u("/pageviews", { unit: "day" });
  const porDia = {};
  for (const p of pv.pageviews || []) porDia[p.x.slice(0, 10)] = { dia: p.x.slice(0, 10), vistas: p.y, visitantes: 0 };
  for (const s of pv.sessions || []) { const k = s.x.slice(0, 10); porDia[k] = { ...(porDia[k] || { dia: k, vistas: 0 }), visitantes: s.y }; }
  const series = await u("/events/series", { unit: "day" }).catch(() => []);
  // personas en el sitio en este momento (Umami "Realtime": activas en los últimos 5 min) y totales de las últimas 24 h
  const activos = await fetch(`/api/websites/${SITIO}/active`, { headers: { Authorization: "Bearer " + tok } }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const s24 = await u("/stats", {}, Math.max(fin - 864e5, INICIO_MS)).catch(() => ({}));
  const num = (x) => (typeof x === "object" && x ? Number(x.value ?? 0) : Number(x || 0));
  // cada comprador desde que existe /gracias (18 dic 2026): la visita de Umami que abrió /gracias?session_id=cs_… es la de esa compra.
  // Así el perfil del panel sabe ciudad, dispositivo, navegador, idioma y pantalla de cada compra. Si algo falla, queda vacío.
  const compras = [];
  try {
    const desdeGracias = Math.max(Date.parse("2026-12-18T00:00:00Z"), INICIO_MS);
    const vistas = [];
    for (let pagina = 1; pagina <= 4; pagina++) {
      const r = await u("/sessions", { path: "/gracias", page: String(pagina), pageSize: "100" }, desdeGracias);
      vistas.push(...(r.data || []));
      if (!r.data || r.data.length < 100) break;
    }
    for (const v of vistas.slice(0, 300)) {
      const act = await fetch(`/api/websites/${SITIO}/sessions/${v.id}/activity?` + new URLSearchParams({ startAt: String(desdeGracias), endAt: String(fin) }), { headers: { Authorization: "Bearer " + tok } })
        .then((r) => (r.ok ? r.json() : [])).catch(() => []);
      const sesiones = new Map(); // session_id de Stripe → cuándo vio /gracias
      for (const e of Array.isArray(act) ? act : []) {
        const m = String(e.urlQuery || "").match(/(?:^|&)session_id=(cs_(?:live|test)_[A-Za-z0-9]+)/);
        if (e.urlPath === "/gracias" && m && !sesiones.has(m[1])) sesiones.set(m[1], e.createdAt || v.firstAt || "");
      }
      for (const [sesion, vio] of sesiones) compras.push({ sesion, vio_gracias: vio, ciudad: v.city || "", region: v.region || "", pais: v.country || "", dispositivo: v.device || "",
        sistema: v.os || "", navegador: v.browser || "", idioma: v.language || "", pantalla: v.screen || "", visitas: Number(v.visits) || 0, primera_visita: v.firstAt || "" });
    }
    // si alguien más abrió después el mismo link de /gracias, se queda la primera visita (la del comprador, que llega directo de Stripe)
    const primera = new Map();
    for (const c of compras) { const p = primera.get(c.sesion); if (!p || String(c.vio_gracias) < String(p.vio_gracias)) primera.set(c.sesion, c); }
    compras.splice(0, compras.length, ...primera.values());
  } catch (e) { /* sin datos de compras: el panel muestra solo el país de Stripe */ }
  return {
    trafico: Object.values(porDia).sort((a, b) => a.dia.localeCompare(b.dia)),
    paginas: (await m30("path", "url")).map((r) => ({ pagina: r.x || "/", vistas: r.y })),
    fuentes: (await m30("referrer")).map((r) => ({ fuente: r.x || "Directo / sin fuente", visitantes: r.y })),
    paises: (await m30("country")).map((r) => ({ pais: r.x || "Desconocido", visitantes: r.y })),
    dispositivos: (await m30("device")).map((r) => ({ dispositivo: r.x || "Desconocido", visitantes: r.y })),
    ciudades: (await m30("city").catch(() => [])).map((r) => ({ ciudad: r.x || "Desconocida", pais: r.country || "", visitantes: r.y })),
    navegadores: (await m30("browser").catch(() => [])).map((r) => ({ navegador: r.x || "Desconocido", visitantes: r.y })),
    sistemas: (await m30("os").catch(() => [])).map((r) => ({ sistema: r.x || "Desconocido", visitantes: r.y })),
    eventos: (Array.isArray(series) ? series : []).map((e) => ({ dia: String(e.t).slice(0, 10), evento: e.x, total: e.y })),
    compras_umami: compras,
    en_vivo: [{ activos: num(activos.visitors ?? activos.x), revisado: new Date().toISOString(), visitantes_24h: num(s24.visitors), visitas_24h: num(s24.visits), vistas_24h: num(s24.pageviews) }],
  };
}
