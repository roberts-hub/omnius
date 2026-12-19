// SPECTRE · Meta Pixel (navegador). Trabaja junto con la función meta-evento (Conversions API) para que Meta
// reconozca las compras de los anuncios aunque haya bloqueadores, sin contar nada dos veces (mismo event_id).
//
// · PageView en cada página pública.
// · ViewContent en /get: "spectre-full-system" o "spectre-lut-pack", value 98/49 USD (otra vez si cambia de edición).
// · InitiateCheckout al hacer clic en comprar ([data-checkout]) con event_id "ic_…"; el mismo evento va por el servidor
//   (navigator.sendBeacon → meta-evento), que además guarda la visita (cookies _fbp/_fbc) para el Purchase del webhook.
// · Purchase en /gracias con event_id "purchase_<sesión de Stripe>" (el webhook manda el mismo); una sola vez aunque
//   recarguen la página.
// · Europa (UE/EEE/Reino Unido/Suiza, por la zona horaria del dispositivo): aviso de cookies; sin "Aceptar" no se carga
//   nada de Meta. En el resto del mundo carga directo.
// · Sin ID en js/meta-config.js no hace nada de Meta.
(() => {
  const ES = document.documentElement.lang === "es";
  const guardar = (k, v) => { try { localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); } catch (_) {} };
  const leer = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const leerJSON = (k) => { try { return JSON.parse(leer(k) || "null"); } catch (_) { return null; } };

  // edición e idioma del último clic en comprar (los usa /gracias aunque el pixel esté apagado)
  const edicionActual = (b) => {
    const fija = b && b.dataset.checkout;
    if (fija === "luts") return "luts";
    if (fija === "completo") return "full";
    const marcada = document.querySelector('[data-ediciones] input[name="edicion"]:checked');
    return marcada && marcada.value === "luts" ? "luts" : "full";
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-checkout]");
    if (b) { guardar("spectre-ultima-edicion", edicionActual(b)); guardar("spectre-idioma-pago", ES ? "es" : "en"); }
  }, true);

  const cfg = window.SPECTRE_META || {};
  const PIXEL = String(cfg.pixel || "");
  if (!/^\d{5,25}$/.test(PIXEL)) return;

  const URL_FN = "https://ytmqltxidizdaxueooso.supabase.co/functions/v1/meta-evento";
  const CONTENIDO = { full: "spectre-full-system", luts: "spectre-lut-pack" };
  const PRECIO = { full: 98, luts: 49 };
  const aleatorio = (n) => {
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const b = crypto.getRandomValues(new Uint8Array(n));
    return Array.from(b, (x) => abc[x % abc.length]).join("");
  };

  const enEuropa = (() => {
    try {
      const z = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return /^Europe\//.test(z) || /^(Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)|Arctic\/Longyearbyen)$/.test(z);
    } catch (_) { return false; }
  })();

  let activo = false;
  function iniciar() {
    if (activo) return;
    activo = true;

    // fbclid (clic en un anuncio) → fbc, por si la cookie _fbc no llega a crearse (dura 90 días)
    try {
      const fbclid = new URLSearchParams(location.search).get("fbclid");
      if (fbclid && /^[\w.-]{8,400}$/.test(fbclid)) guardar("spectre-fbc", { v: "fb.1." + Date.now() + "." + fbclid, t: Date.now() });
    } catch (_) {}

    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    /* eslint-enable */
    window.fbq("init", PIXEL);
    window.fbq("track", "PageView");

    // id de visita: viaja a Stripe dentro de client_reference_id (js/main.js) para unir la compra con estas cookies
    let v = leerJSON("spectre-meta-visita");
    if (!v || !/^m_[A-Za-z0-9]{8,40}$/.test(v.id || "") || Date.now() - v.t > 7 * 864e5) { v = { id: "m_" + aleatorio(20), t: Date.now() }; guardar("spectre-meta-visita", v); }
    window.SPECTRE_META.visita = v.id;
    try { window.dispatchEvent(new Event("spectre-meta-listo")); } catch (_) {}

    const cookie = (n) => { const m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : null; };
    const fbc = () => { const c = cookie("_fbc"); if (c) return c; const g = leerJSON("spectre-fbc"); return g && Date.now() - g.t < 90 * 864e5 ? g.v : null; };
    const datos = (ed) => ({ value: PRECIO[ed], currency: "USD", content_ids: [CONTENIDO[ed]], content_type: "product", num_items: 1 });

    // ViewContent en /get (y otra vez si cambia de edición)
    const selector = document.querySelector("[data-ediciones]");
    if (selector) {
      window.fbq("track", "ViewContent", datos(edicionActual()));
      selector.addEventListener("change", () => window.fbq("track", "ViewContent", datos(edicionActual())));
    }

    // InitiateCheckout (navegador + servidor con el mismo event_id). El beacon no frena la ida a Stripe.
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-checkout]");
      if (!b) return;
      const ed = edicionActual(b);
      const eventId = "ic_" + aleatorio(20);
      try { window.fbq("track", "InitiateCheckout", datos(ed), { eventID: eventId }); } catch (_) {}
      try {
        const cuerpo = JSON.stringify({ tipo: "checkout", event_id: eventId, visita: v.id, fbp: cookie("_fbp"), fbc: fbc(), url: location.origin + location.pathname, edicion: ed });
        if (!(navigator.sendBeacon && navigator.sendBeacon(URL_FN, new Blob([cuerpo], { type: "text/plain" })))) {
          fetch(URL_FN, { method: "POST", body: cuerpo, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
        }
      } catch (_) {}
    }, true);

    // Purchase en /gracias
    if (document.body && document.body.dataset.pagina === "gracias") compra();
  }

  async function compra() {
    const sesion = new URLSearchParams(location.search).get("session_id") || "";
    if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(sesion)) return;
    const marca = "spectre-purchase-" + sesion;
    if (leer(marca)) return; // ya se mandó (recarga de la página)
    guardar(marca, String(Date.now()));
    // monto real (con descuentos y moneda) desde la compra registrada; el webhook puede tardar unos segundos
    let d = null;
    for (let i = 0; i < 6 && !d; i++) {
      try {
        const r = await fetch(URL_FN + "?sesion=" + encodeURIComponent(sesion), { cache: "no-store" });
        if (r.ok) d = await r.json();
      } catch (_) {}
      if (!d) await new Promise((ok) => setTimeout(ok, 1500));
    }
    const ed = d && d.edicion === "luts" ? "luts" : d ? "full" : (leer("spectre-ultima-edicion") === "luts" ? "luts" : "full");
    const valor = d && typeof d.value === "number" ? d.value : PRECIO[ed];
    const moneda = d && /^[A-Z]{3}$/.test(d.currency || "") ? d.currency : "USD";
    window.fbq("track", "Purchase", { value: valor, currency: moneda, content_ids: [CONTENIDO[ed]], content_type: "product", num_items: 1 }, { eventID: "purchase_" + sesion });
  }

  // ── aviso de cookies (solo Europa) ──
  function aviso() {
    const caja = document.createElement("div");
    caja.className = "aviso-cookies";
    caja.setAttribute("role", "dialog");
    caja.setAttribute("aria-label", ES ? "Cookies" : "Cookies");
    const enlace = ES ? "/es/privacidad" : "/terms#privacy";
    caja.innerHTML = `<p>${ES
      ? "Usamos cookies de Meta para medir nuestros anuncios. ¿Las aceptas?"
      : "We use Meta cookies to measure our ads. Do you accept them?"} <a href="${enlace}">${ES ? "Privacidad" : "Privacy"}</a></p>
      <div><button type="button" data-cookies="no">${ES ? "Rechazar" : "Decline"}</button><button type="button" data-cookies="si">${ES ? "Aceptar" : "Accept"}</button></div>`;
    const estilo = document.createElement("style");
    estilo.textContent = `.aviso-cookies{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;width:min(560px,calc(100% - 32px));display:flex;gap:16px;align-items:center;justify-content:space-between;padding:14px 16px;background:#0b0b0a;color:#eae0c5;border:1px solid rgba(176,165,149,.28);border-radius:10px;font:13px/1.45 "IBM Plex Mono",monospace;box-shadow:0 10px 40px rgba(0,0,0,.5)}
      .aviso-cookies p{margin:0}.aviso-cookies a{color:#b0a595}.aviso-cookies div{display:flex;gap:8px;flex-shrink:0}
      .aviso-cookies button{font:inherit;cursor:pointer;padding:8px 12px;border-radius:6px;border:1px solid rgba(176,165,149,.4);background:transparent;color:#eae0c5}
      .aviso-cookies button[data-cookies="si"]{background:#eae0c5;color:#0b0b0a;border-color:#eae0c5}
      @media (max-width:520px){.aviso-cookies{flex-direction:column;align-items:stretch}.aviso-cookies div{justify-content:flex-end}}`;
    document.head.appendChild(estilo);
    document.body.appendChild(caja);
    caja.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cookies]");
      if (!b) return;
      guardar("spectre-cookies", b.dataset.cookies);
      caja.remove();
      if (b.dataset.cookies === "si") iniciar();
    });
  }

  const decision = leer("spectre-cookies");
  if (!enEuropa || decision === "si") iniciar();
  else if (decision !== "no") {
    if (document.body) aviso(); else document.addEventListener("DOMContentLoaded", aviso);
  }
})();
