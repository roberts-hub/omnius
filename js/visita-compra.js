// SPECTRE · /gracias: guarda al instante desde dónde y con qué compró cada comprador (ciudad, estado, país, idioma,
// pantalla y navegador), para el perfil del comprador en /admin. Antes eso solo llegaba con la revisión de Umami de cada hora.
// · La ubicación sale de la IP con GeoJS (get.geojs.io; si falla, ipapi.co). Lo dice la política de privacidad.
// · En Europa solo se busca la ubicación si la persona aceptó el aviso de cookies; si no, se guarda lo demás.
// · Una sola vez por compra; si algo falla no pasa nada (no toca el pago, el correo ni las descargas).
(() => {
  const sesion = new URLSearchParams(location.search).get("session_id") || "";
  if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(sesion)) return;
  const CFG = window.SPECTRE_CUENTAS;
  if (!CFG || !CFG.url || !CFG.llave) return;
  const leer = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const marca = "spectre-visita-" + sesion;
  if (leer(marca)) return;

  const zona = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) { return ""; } })();
  const enEuropa = /^Europe\//.test(zona) || /^(Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)|Arctic\/Longyearbyen)$/.test(zona);
  const conTiempo = (url, ms) => fetch(url, { cache: "no-store", signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined });
  const texto = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

  async function ubicacion() {
    if (enEuropa && leer("spectre-cookies") !== "si") return {};
    try {
      const d = await (await conTiempo("https://get.geojs.io/v1/ip/geo.json", 5000)).json();
      if (d && (d.city || d.country_code)) return { ciudad: texto(d.city, 80), region: texto(d.region, 80), pais: texto(d.country_code, 2).toUpperCase() };
    } catch (_) {}
    try {
      const d = await (await conTiempo("https://ipapi.co/json/", 5000)).json();
      if (d && (d.city || d.country_code)) return { ciudad: texto(d.city, 80), region: texto(d.region, 80), pais: texto(d.country_code, 2).toUpperCase() };
    } catch (_) {}
    return {};
  }

  async function registrar() {
    const u = await ubicacion();
    const datos = {
      p_sesion: sesion, p_ciudad: u.ciudad || null, p_region: u.region || null, p_pais: /^[A-Z]{2}$/.test(u.pais || "") ? u.pais : null,
      p_idioma: texto(navigator.language || "", 20) || null,
      p_pantalla: screen && screen.width ? `${screen.width}x${screen.height}` : null, p_zona: texto(zona, 60) || null,
    };
    // la compra la registra el webhook de Stripe; puede tardar unos segundos en existir
    for (let i = 0; i < 8; i++) {
      try {
        const r = await fetch(`${CFG.url}/rest/v1/rpc/registrar_visita_compra`, {
          method: "POST", headers: { apikey: CFG.llave, Authorization: "Bearer " + CFG.llave, "Content-Type": "application/json" },
          body: JSON.stringify(datos),
        });
        if (r.ok && (await r.json()) === true) { try { localStorage.setItem(marca, String(Date.now())); } catch (_) {} return; }
      } catch (_) {}
      await new Promise((ok) => setTimeout(ok, 2000));
    }
  }
  if (document.readyState === "complete") registrar(); else addEventListener("load", registrar);
})();
