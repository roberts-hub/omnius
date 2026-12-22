// ══════════ SPECTRE — main.js ══════════

// Link de pago de cada edición (ver PAGOS.md). Sirve cualquiera de los dos:
// · Lemon Squeezy: https://TIENDA.lemonsqueezy.com/checkout/buy/UUID?embed=1&media=0  → abre encima de la página
// · Stripe (Payment Link): https://buy.stripe.com/XXXXXXXX                            → abre la página de pago de Stripe
const CHECKOUT_URLS = {
  completo: "https://buy.stripe.com/fZu4gz5KldlO5Ry3w01kA08", // Full System (LUTs + node tree + tutorial) — $98
  luts: "https://buy.stripe.com/5kQ5kD0q181u7ZG0jO1kA04",     // LUTs Only (sin DaVinci Resolve) — $49
};
const urlLista = (u) => !!u && !u.startsWith("TODO");

// ── Edición elegida (get.html → /get) ──
// [data-checkout] vacío sigue la edición elegida; data-checkout="luts" fija una.
// ?edition=luts en la URL abre la página con LUTs Only ya elegida.
let edicion = "completo";
const botonesCheckout = document.querySelectorAll("[data-checkout]");
// el pago de Stripe sale en el idioma de la página (inglés por default; español solo si eligió /es/),
// no en el del teléfono del comprador (Stripe lo traduciría solo y quedaría mezclado)
const IDIOMA_PAGO = document.documentElement.lang === "es" ? "es" : "en";
const conIdioma = (u) => (u && u.includes("buy.stripe.com") ? u + (u.includes("?") ? "&" : "?") + "locale=" + IDIOMA_PAGO : u);

// ── De dónde vino el visitante (YouTube, Instagram…) ──
// 1) los links cortos (/yt, /ig, /tt, /wa → js/corto.js) o un link con ?utm_source= (lo más preciso: dice qué video o post)
// 2) si no, se detecta solo: la página de la que vino (referrer) o el navegador interno de la app (Instagram, Facebook,
//    TikTok…, que se identifica aunque esconda el referrer). Un link corto no lo pisa una detección automática.
// Dura 30 días en este dispositivo y viaja a Stripe como client_reference_id ("src_youtube_video_masterclass"): el webhook
// lo guarda con la compra. En Umami cada visita deja un evento "llegada-<canal>" (una vez por sesión). Solo el canal.
const ORIGEN = (() => {
  const limpio = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  const ahora = Date.now(), DIAS30 = 30 * 864e5;
  const q = new URLSearchParams(location.search);
  const detectar = () => {
    const ua = navigator.userAgent || "";
    if (/Instagram/i.test(ua)) return "instagram";
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
    if (/musical_ly|Bytedance|TikTok/i.test(ua)) return "tiktok";
    if (/Snapchat/i.test(ua)) return "snapchat";
    if (/LinkedInApp/i.test(ua)) return "linkedin";
    let host = "";
    try { host = new URL(document.referrer).hostname.replace(/^www\./, ""); } catch (_) { return ""; }
    if (!host || /(^|\.)spectrecolor\.com$/.test(host) || host === "buy.stripe.com" || host === "checkout.stripe.com") return "";
    const reglas = [[/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"], [/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/, "facebook"],
      [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "x"], [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"], [/(^|\.)pinterest\./, "pinterest"],
      [/(^|\.)reddit\.com$/, "reddit"], [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"], [/(^|\.)(t\.me|telegram\.org)$/, "telegram"], [/(^|\.)google\./, "google"],
      [/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com)$/, "buscador"], [/(mail\.|outlook\.|proton\.)/, "correo"], [/(^|\.)twowaves\.mx$/, "twowaves"]];
    for (const [re, canal] of reglas) if (re.test(host)) return canal;
    return "otro-sitio";
  };
  try {
    let o = JSON.parse(localStorage.getItem("spectre-origen") || "null");
    if (o && ahora - (o.t || 0) > DIAS30) o = null;
    if (q.get("utm_source")) {
      // alias que ponen las apps solas (Instagram agrega ?utm_source=ig a los links de la bio y las historias)
      const ALIAS = { ig: "instagram", yt: "youtube", fb: "facebook", tt: "tiktok", wa: "whatsapp", tw: "x", twitter: "x" };
      const fuente = limpio(q.get("utm_source"));
      o = { fuente: ALIAS[fuente] || fuente, medio: limpio(q.get("utm_medium")), campana: limpio(q.get("utm_campaign")), t: ahora };
      localStorage.setItem("spectre-origen", JSON.stringify(o));
    } else {
      const auto = detectar();
      // la detección automática solo reemplaza otra automática (o nada): un link corto manda por 30 días
      if (auto && (!o || o.medio === "auto")) { o = { fuente: auto, medio: "auto", campana: "", t: ahora }; localStorage.setItem("spectre-origen", JSON.stringify(o)); }
    }
    // Umami: un evento por sesión con el canal ("llegada-youtube", "llegada-directo"…) para contar visitas por canal
    if (!sessionStorage.getItem("spectre-llegada")) {
      sessionStorage.setItem("spectre-llegada", "1");
      const canal = (o && limpio(o.fuente)) || "directo";
      const mandar = () => window.umami && window.umami.track("llegada-" + canal);
      if (window.umami) mandar(); else window.addEventListener("load", () => setTimeout(mandar, 300), { once: true });
    }
    if (!o || !o.fuente) return "";
    return ["src", limpio(o.fuente), limpio(o.medio), limpio(o.campana)].filter(Boolean).join("_").slice(0, 120);
  } catch (_) { return ""; }
})();
// Meta Pixel (js/meta-pixel.js): si está activo y hay permiso, agrega "__m_<visita>" para que el servidor una la compra
// con las cookies de Meta de esta visita. Sin pixel queda exactamente igual que antes.
const visitaMeta = () => { const v = window.SPECTRE_META && window.SPECTRE_META.visita; return /^m_[A-Za-z0-9]{8,40}$/.test(v || "") ? v : ""; };
const referenciaPago = () => [ORIGEN, visitaMeta()].filter(Boolean).join("__");
const conOrigen = (u) => { const ref = referenciaPago(); return ref && u && u.includes("buy.stripe.com") ? u + (u.includes("?") ? "&" : "?") + "client_reference_id=" + ref : u; };
// ── código de descuento por link: spectrecolor.com/get?codigo=EARLY-20 (también ?code= o ?promo=) ──
// Se guarda 48 h en este dispositivo y viaja a Stripe como prefilled_promo_code: el comprador lo ve ya puesto en el pago
// (y lo puede quitar). Stripe decide si vale (vigencia, usos, producto); mayúsculas o minúsculas da igual.
const CODIGO = (() => {
  const limpio = (x) => String(x || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 30);
  try {
    const q = new URLSearchParams(location.search);
    const nuevo = limpio(q.get("codigo") || q.get("code") || q.get("promo"));
    if (nuevo.length >= 3) { localStorage.setItem("spectre-codigo", JSON.stringify({ c: nuevo, t: Date.now() })); return nuevo; }
    const g = JSON.parse(localStorage.getItem("spectre-codigo") || "null");
    if (g && Date.now() - g.t < 48 * 36e5) return limpio(g.c);
  } catch (_) {}
  return "";
})();
// promo vigente para todos (js/fin-de-ano.js → window.SPECTRE_PROMO); un código propio por link manda sobre ella
const codigoPromo = () => { const p = window.SPECTRE_PROMO; return p && Date.now() < p.vence && /^[A-Z0-9-]{3,30}$/.test(p.codigo || "") ? p.codigo : ""; };
const conCodigo = (u) => { const c = CODIGO || codigoPromo(); return c && u && u.includes("buy.stripe.com") ? u + (!u.includes("?") ? "?" : /[?&]$/.test(u) ? "" : "&") + "prefilled_promo_code=" + encodeURIComponent(c) : u; };
const urlDe = (b) => conCodigo(conOrigen(conIdioma(CHECKOUT_URLS[b.dataset.checkout || edicion])));
// el clic en "comprar" también lleva la fuente en Umami (embudo por canal)
if (ORIGEN) botonesCheckout.forEach((b) => b.setAttribute("data-umami-event-origen", ORIGEN.replace(/^src_/, "")));
// y un evento por canal ("checkout-youtube", "checkout-directo") para el embudo por canal del tablero
const CANAL = ORIGEN ? ORIGEN.split("_")[1] : "directo";
botonesCheckout.forEach((b) => b.addEventListener("click", () => { try { window.umami && window.umami.track("checkout-" + CANAL); } catch (_) {} }));
const actualizarCheckout = () => botonesCheckout.forEach((b) => {
  const u = urlDe(b);
  if (urlLista(u)) b.href = u;
});

const selectorEdicion = document.querySelector("[data-ediciones]");
if (selectorEdicion) {
  const opciones = [...selectorEdicion.querySelectorAll('input[name="edicion"]')];
  const elegir = (valor) => {
    const opcion = opciones.find((o) => o.value === valor);
    if (!opcion) return;
    opcion.checked = true;
    edicion = valor;
    document.querySelectorAll("[data-oferta-texto]").forEach((el) => {
      const texto = opcion.dataset[el.dataset.ofertaTexto];
      if (texto) el.textContent = texto;
    });
    document.querySelectorAll("[data-oferta-panel]").forEach((p) => {
      p.hidden = p.dataset.ofertaPanel !== valor;
    });
    // Umami: los clics de compra se registran con la edición elegida
    botonesCheckout.forEach((b) => b.setAttribute("data-umami-event-edicion", valor === "luts" ? "luts" : "full"));
    actualizarCheckout();
  };
  opciones.forEach((o) => o.addEventListener("change", () => {
    elegir(o.value);
    if (window.umami) window.umami.track("edicion", { edicion: o.value === "luts" ? "luts" : "full" });
    const url = new URL(location.href);
    if (o.value === "completo") url.searchParams.delete("edition");
    else url.searchParams.set("edition", o.value);
    history.replaceState(null, "", url);
  }));
  document.querySelectorAll("[data-elige-edicion]").forEach((b) => b.addEventListener("click", () => {
    const o = opciones.find((x) => x.value === b.dataset.eligeEdicion);
    if (o) { o.click(); selectorEdicion.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }));
  elegir(new URLSearchParams(location.search).get("edition") === "luts" ? "luts" : "completo");
}

// ── Caja 3D (get.html → /get): giro ligero al hacer scroll ──
const caja = document.querySelector(".caja");
if (caja && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let pendiente = false;
  const girar = () => {
    pendiente = false;
    const p = Math.min(Math.max(window.scrollY / (window.innerHeight * 0.8), 0), 1);
    caja.style.setProperty("--giro", p.toFixed(3));
  };
  window.addEventListener("scroll", () => {
    if (!pendiente) { pendiente = true; requestAnimationFrame(girar); }
  }, { passive: true });
  girar();
}

// ── Checkout ──
// Con un link real, [data-checkout] lleva al pago de su edición. Si es de Lemon Squeezy se abre
// encima de la página (overlay, carga lemon.js); si es de Stripe, va a su página de pago.
// Sin links, los botones conservan su href y no se descarga nada.
const esLemon = (u) => urlLista(u) && /lemonsqueezy\.com/.test(u);
if (botonesCheckout.length) actualizarCheckout();
// el pixel de Meta puede quedar listo después (aviso de cookies en Europa): se vuelven a armar los links de pago
window.addEventListener("spectre-meta-listo", () => { if (botonesCheckout.length) actualizarCheckout(); });
if (botonesCheckout.length && Object.values(CHECKOUT_URLS).some(esLemon)) {
  const s = document.createElement("script");
  s.src = "https://assets.lemonsqueezy.com/lemon.js";
  s.defer = true;
  s.onload = () => window.createLemonSqueezy && window.createLemonSqueezy();
  document.head.appendChild(s);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-checkout]");
    if (!b) return;
    const u = urlDe(b);
    if (!esLemon(u) || !window.LemonSqueezy) return;
    e.preventDefault();
    window.LemonSqueezy.Url.Open(u);
  });
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── INTRO: frase palabra por palabra → iconos rápidos → sitio (estilo mastermind) ──
// Solo en la primera visita de la sesión; un clic o cualquier tecla la adelanta.
const loader = document.getElementById("loader");
if (loader) {
  const intro = loader.querySelector(".loader-intro");
  const glyphs = loader.querySelectorAll(".glyph");
  const lineas = [...intro.querySelectorAll(".intro-linea")];
  const PASO = 170; // ms por icono: cambio rápido
  const VUELTAS = 2; // los iconos se repiten para llenar el mismo tiempo de antes
  const SOSTENER_MARCA = 750; // la marca SPECTRE se queda un momento antes de disolverse
  const timers = [];
  const despues = (ms, fn) => timers.push(setTimeout(fn, ms));

  let yaVisto = false;
  try { yaVisto = sessionStorage.getItem("omnius-intro") === "1"; } catch (e) {}

  // el loader se disuelve mientras el video "enfoca"; el contenido del hero entra al final
  let introCerrada = false;
  const cerrarIntro = () => {
    if (introCerrada) return;
    introCerrada = true;
    timers.forEach(clearTimeout);
    // si se adelanta (toque, clic o tecla) a media frase: la frase se va primero (0.6 s), antes de que entre
    // el título del hero (1.1 s); si no, se veía su fantasma detrás de "SPECTRE" mientras el fondo se disolvía
    intro.classList.add("fuera");
    loader.classList.add("fuera");
    document.body.classList.remove("cargando");
    try { sessionStorage.setItem("omnius-intro", "1"); } catch (e) {}
    setTimeout(() => document.body.classList.add("listo"), 1100);
    setTimeout(() => loader.remove(), 2000);
  };

  if (reduceMotion || yaVisto) {
    loader.remove();
    requestAnimationFrame(() => document.body.classList.add("listo"));
  } else {
    document.body.classList.add("cargando");

    // separa cada línea en palabras con delay en cascada (relativo a su línea)
    lineas.forEach((linea) => {
      const palabras = linea.textContent.trim().split(/\s+/);
      linea.textContent = "";
      palabras.forEach((palabra, i) => {
        const span = document.createElement("span");
        span.className = "palabra";
        span.textContent = palabra;
        span.style.setProperty("--d", i * 0.09 + "s");
        linea.appendChild(span);
      });
    });

    // espera a que Archivo esté cargada (máx. 1.2 s) para que la frase no cambie de fuente a medio animar
    const fuenteLista = Promise.race([
      document.fonts ? document.fonts.load('700 32px "Archivo"') : Promise.resolve(),
      new Promise((r) => setTimeout(r, 1200)),
    ]).catch(() => {});

    fuenteLista.then(() => {
      if (introCerrada) return;
      // las líneas entran una tras otra y se quedan apiladas
      let t = 300;
      lineas.forEach((linea) => {
        despues(t, () => linea.classList.add("activa"));
        t += linea.children.length * 90 + 450;
      });

      // la frase se desvanece y los iconos pasan rápido, dos vueltas, terminando en la marca SPECTRE
      t += 1000;
      despues(t, () => {
        intro.classList.add("fuera");
        loader.classList.add("fase-iconos");
      });
      const secuencia = Array.from({ length: glyphs.length * VUELTAS }, (_, k) => glyphs[k % glyphs.length]);
      secuencia.forEach((g, i) => {
        despues(t + 500 + i * PASO, () => {
          glyphs.forEach((x) => x.classList.remove("activo"));
          g.classList.add("activo");
        });
      });
      despues(t + 500 + (secuencia.length - 1) * PASO + SOSTENER_MARCA, cerrarIntro);
    });

    loader.addEventListener("click", cerrarIntro, { once: true });
    document.addEventListener("keydown", function saltarConTecla() {
      if (document.body.classList.contains("cargando")) cerrarIntro();
      document.removeEventListener("keydown", saltarConTecla);
    });
  }
}

// ── header: transparente sobre el video, sólido al pasar el hero ──
const cabecera = document.querySelector(".cabecera");
const heroVideo = document.querySelector(".hero-video");
if (heroVideo) {
  new IntersectionObserver(
    ([e]) => cabecera.classList.toggle("solida", !e.isIntersecting),
    { rootMargin: "-80px 0px 0px 0px" }
  ).observe(heroVideo);
}

// ── comparadores antes/después ──
// Fluidez en celular:
// · el movimiento es solo transform (vía --x) y se pinta una vez por cuadro; nada se repinta al arrastrar
// · la línea sigue al dedo de forma RELATIVA (desde donde estaba): nunca brinca a donde tocaste
// · la dirección se decide rápido si el gesto es claramente horizontal; si es vertical o ambiguo, la
//   página hace scroll normal (un scroll con el pulgar que arranca un poco de lado no se "roba")
// · el slider SOLO se mueve arrastrando: un toque suelto o pasar el cursor no lo mueven
const UMBRAL_TOUCH = 6;      // px mínimos antes de decidir en touch
const UMBRAL_DUDOSO = 14;    // si a 6 px el gesto es ambiguo, se espera hasta aquí
const RAZON_HORIZONTAL = 1.5; // dx debe superar a dy por este factor (ángulo < ~34°) para arrastrar de inmediato
const UMBRAL_MOUSE = 3;

// posición inicial: línea al 25% → se ve 3/4 del resultado final (after)
const X_INICIAL = 25;

document.querySelectorAll("[data-comparador]").forEach((comp) => {
  let x = X_INICIAL;
  let pendiente = null;
  let cuadro = 0;

  const pintar = () => {
    cuadro = 0;
    if (pendiente === null) return;
    x = pendiente;
    pendiente = null;
    comp.style.setProperty("--x", x.toFixed(2));
  };
  const setX = (pct) => {
    pendiente = Math.min(Math.max(pct, 0), 100);
    if (!cuadro) cuadro = requestAnimationFrame(pintar);
  };
  const anunciar = () => {
    const v = Math.round(pendiente ?? x);
    comp.setAttribute("aria-valuenow", v);
    comp.setAttribute("aria-valuetext", v + "% before, rest graded");
  };
  // salto con deslizamiento suave (teclado)
  const deslizarA = (pct) => {
    comp.classList.add("deslizando");
    setX(pct);
    anunciar();
    clearTimeout(comp._fin);
    comp._fin = setTimeout(() => comp.classList.remove("deslizando"), 460);
  };

  comp.tabIndex = 0;
  comp.setAttribute("role", "slider");
  comp.setAttribute("aria-label", "Before and after comparison");
  comp.setAttribute("aria-valuemin", "0");
  comp.setAttribute("aria-valuemax", "100");
  comp.setAttribute("aria-valuenow", String(X_INICIAL));

  let ancho = 1;
  // { id, tipo, x0, y0, arrastrando, base, inicioX, xAntes }
  let gesto = null;

  const soltar = () => {
    if (gesto && gesto.arrastrando) {
      try { comp.releasePointerCapture(gesto.id); } catch (_) {}
      anunciar();
    }
    gesto = null;
    comp.classList.remove("arrastrando");
  };

  // pista: un empujón sutil de la línea para sugerir que se puede arrastrar (una sola vez).
  // No arranca si la persona ya tocó el slider, y se retira en cuanto lo toca.
  let pistaActiva = false;
  comp._pista = () => {
    if (pistaActiva || comp._pistaHecha) return;
    comp._pistaHecha = true;
    pistaActiva = true;
    const DURACION = 1400;
    const AMPLITUD = 5; // % — un empujón sutil, no un vaivén
    const inicio = performance.now();
    const paso = (ahora) => {
      if (!pistaActiva || gesto) { pistaActiva = false; return; }
      const p = Math.min((ahora - inicio) / DURACION, 1);
      setX(X_INICIAL + AMPLITUD * Math.sin(Math.PI * p) ** 2);
      if (p < 1) requestAnimationFrame(paso);
      else pistaActiva = false;
    };
    requestAnimationFrame(paso);
  };
  const cancelarPista = () => {
    comp._pistaHecha = true;
    if (pistaActiva) { pistaActiva = false; setX(X_INICIAL); }
  };

  const empezarArrastre = (e) => {
    gesto.arrastrando = true;
    gesto.base = pendiente ?? x;   // la línea parte de donde está…
    // …y se mueve lo mismo que el dedo desde aquí (sin brincos); con mouse, desde donde se presionó
    gesto.inicioX = gesto.tipo === "mouse" ? gesto.x0 : e.clientX;
    try { comp.setPointerCapture(e.pointerId); } catch (_) {}
    comp.classList.add("arrastrando");
  };

  comp.addEventListener("pointerdown", (e) => {
    cancelarPista();
    if (e.button !== 0) return;
    ancho = comp.getBoundingClientRect().width || 1;
    gesto = { id: e.pointerId, tipo: e.pointerType, x0: e.clientX, y0: e.clientY, arrastrando: false, xAntes: pendiente ?? x };
    if (e.pointerType === "mouse") e.preventDefault(); // sin selección de texto ni arrastre de imagen
  });

  comp.addEventListener("pointermove", (e) => {
    if (!gesto || e.pointerId !== gesto.id) return;
    if (!gesto.arrastrando) {
      const dx = Math.abs(e.clientX - gesto.x0);
      const dy = Math.abs(e.clientY - gesto.y0);
      if (gesto.tipo === "mouse") {
        if (e.buttons === 0) { soltar(); return; }
        if (dx < UMBRAL_MOUSE) return;
      } else {
        const d = Math.hypot(dx, dy);
        if (d < UMBRAL_TOUCH) return;
        const horizontal = dx > dy * RAZON_HORIZONTAL;
        if (!horizontal) {
          if (dy >= dx) { gesto = null; return; }   // vertical: es scroll de la página
          if (d < UMBRAL_DUDOSO) return;           // ambiguo: un poco más de recorrido
        }
      }
      empezarArrastre(e);
    }
    setX(gesto.base + ((e.clientX - gesto.inicioX) / ancho) * 100);
  });

  const terminar = (e) => {
    if (!gesto || e.pointerId !== gesto.id) return;
    soltar();
  };
  comp.addEventListener("pointerup", terminar);
  // el navegador se quedó con el gesto (scroll): el slider regresa a donde estaba
  comp.addEventListener("pointercancel", (e) => {
    if (gesto && e.pointerId === gesto.id && gesto.arrastrando) setX(gesto.xAntes);
    terminar(e);
  });
  // solo cuenta si el que pierde la captura es el slider: lostpointercapture burbujea desde las capas
  // internas, y tomarlo como "se soltó" congelaba el arrastre al empezar del lado del antes
  comp.addEventListener("lostpointercapture", (e) => { if (e.target === comp) terminar(e); });
  window.addEventListener("blur", soltar);

  // mientras se arrastra en horizontal, la página no se mueve (evita el temblor diagonal en celular)
  comp.addEventListener("touchmove", (e) => {
    if (gesto && gesto.arrastrando && e.cancelable) e.preventDefault();
  }, { passive: false });

  comp.addEventListener("keydown", (e) => {
    cancelarPista();
    const actual = pendiente ?? x;
    if (e.key === "ArrowLeft") { deslizarA(actual - 5); e.preventDefault(); }
    if (e.key === "ArrowRight") { deslizarA(actual + 5); e.preventDefault(); }
    if (e.key === "Home") { deslizarA(0); e.preventDefault(); }
    if (e.key === "End") { deslizarA(100); e.preventDefault(); }
  });
});

// ── carrusel de sliders (infinito) ──
// El clip activo queda centrado con vecinos a ambos lados; al pasar del último sigue el primero.
// Técnica: los clips se rotan en el DOM (el del extremo pasa al otro lado) sin transición,
// y solo se anima el desplazamiento corto; así el movimiento siempre es continuo.
// Flechas, rayitas o clic en un vecino cambian de clip. La pista (empujón sutil) solo la primera vez.
const carrusel = document.querySelector(".carrusel");
if (carrusel) {
  const ventana = carrusel.querySelector(".carrusel-ventana");
  const pista = carrusel.querySelector(".carrusel-pista");
  const slides = [...pista.querySelectorAll(".look")];
  const n = slides.length;
  const CENTRO = Math.floor((n - 1) / 2); // posición fija del clip activo dentro de la pista
  const flechas = carrusel.querySelectorAll(".carrusel-flecha");
  const contador = carrusel.querySelector(".carrusel-contador .actual");
  const puntosCaja = carrusel.querySelector(".carrusel-puntos");
  let activo = 0; // índice "lógico" (orden original de los clips)
  let animando = false;
  let terminarYa = null; // completa al instante la animación en curso
  let visible = false;
  slides.forEach((s, i) => { s._indice = i; });

  const puntos = slides.map((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "carrusel-punto";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-label", "Example " + (i + 1));
    b.addEventListener("click", () => {
      let d = (((i - activo) % n) + n) % n;
      if (d > n / 2) d -= n; // camino más corto, hacia cualquier lado
      mover(d);
    });
    puntosCaja.appendChild(b);
    return b;
  });

  const colocar = (posicion, animar) => {
    const ancho = slides[0].offsetWidth;
    const hueco = parseFloat(getComputedStyle(pista).columnGap) || 0;
    if (!animar) pista.style.transition = "none";
    pista.style.setProperty("--desplazamiento", (ventana.clientWidth - ancho) / 2 - posicion * (ancho + hueco) + "px");
    if (!animar) { void pista.offsetWidth; pista.style.transition = ""; }
  };

  const marcar = () => {
    const enPista = [...pista.children];
    slides.forEach((s) => {
      const esActivo = s._indice === activo;
      s.classList.toggle("activo", esActivo);
      s.setAttribute("aria-hidden", esActivo ? "false" : "true");
      const c = s.querySelector("[data-comparador]");
      if (c) c.tabIndex = esActivo ? 0 : -1;
    });
    // precarga: los dos clips a cada lado del activo
    const pos = enPista.findIndex((s) => s._indice === activo);
    enPista.forEach((s, k) => {
      if (Math.abs(k - pos) <= 2) s.querySelectorAll("img").forEach((img) => {
        img.loading = "eager";
        // decodificar antes de que se vea: así el primer arrastre no espera a que el teléfono descomprima la foto
        if (img.decode) img.decode().catch(() => {});
      });
    });
    puntos.forEach((p, k) => p.setAttribute("aria-selected", k === activo ? "true" : "false"));
    contador.textContent = String(activo + 1).padStart(2, "0");
  };

  const alTerminar = (fn) => {
    let hecho = false;
    const listo = (e) => {
      if (e && (e.target !== pista || e.propertyName !== "transform")) return;
      if (hecho) return;
      hecho = true;
      pista.removeEventListener("transitionend", listo);
      fn();
    };
    pista.addEventListener("transitionend", listo);
    setTimeout(listo, reduceMotion ? 0 : 900); // respaldo (pestaña oculta, sin transición)
    terminarYa = () => listo();
  };

  const mover = (d) => {
    if (d === 0) return;
    if (animando && terminarYa) terminarYa(); // toques rápidos: se encadenan en vez de ignorarse
    animando = true;
    activo = (((activo + d) % n) + n) % n;
    if (d > 0) {
      marcar();
      colocar(CENTRO + d, true);
      alTerminar(() => {
        for (let k = 0; k < d; k++) pista.appendChild(pista.firstElementChild);
        colocar(CENTRO, false);
        animando = false;
      });
    } else {
      for (let k = 0; k < -d; k++) pista.insertBefore(pista.lastElementChild, pista.firstElementChild);
      colocar(CENTRO - d, false);
      marcar();
      colocar(CENTRO, true);
      alTerminar(() => { animando = false; });
    }
  };

  flechas.forEach((f) => f.addEventListener("click", () => mover(Number(f.dataset.dir))));
  // clic en un clip vecino: lo trae al centro
  slides.forEach((s) => s.addEventListener("click", () => {
    if (animando && terminarYa) terminarYa(); // posición real antes de calcular la distancia
    const d = [...pista.children].indexOf(s) - CENTRO;
    if (d !== 0) mover(d);
  }));
  // flechas del teclado cuando el foco está en los controles
  carrusel.querySelector(".carrusel-controles").addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { mover(-1); e.preventDefault(); }
    if (e.key === "ArrowRight") { mover(1); e.preventDefault(); }
  });

  // solo si cambia el ancho: en celular la barra del navegador cambia el alto al hacer scroll
  let anchoCarrusel = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === anchoCarrusel) return;
    anchoCarrusel = window.innerWidth;
    colocar(CENTRO, false);
  });

  if ("IntersectionObserver" in window) {
    const obsCarrusel = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !visible) {
        visible = true;
        const comp = slides[activo].querySelector("[data-comparador]");
        if (comp && comp._pista && !reduceMotion) setTimeout(() => comp._pista(), 650);
        obsCarrusel.disconnect();
      }
    }, { threshold: 0.5 });
    obsCarrusel.observe(ventana);
  }

  // estado inicial: el primer clip al centro, los últimos a su izquierda
  for (let k = 0; k < CENTRO; k++) pista.insertBefore(pista.lastElementChild, pista.firstElementChild);
  marcar();
  colocar(CENTRO, false);
}

// ── looks en cuadrícula: botón para ver los 10 y una pista de "arrastra" en el primero al aparecer ──
const looksSec = document.querySelector(".looks");
if (looksSec && looksSec.querySelector(".looks-rejilla")) {
  const mas = looksSec.querySelector("[data-looks-mas]");
  if (mas) mas.addEventListener("click", () => {
    looksSec.classList.add("todos");
    mas.setAttribute("aria-expanded", "true");
  });
  const primero = looksSec.querySelector("[data-comparador]");
  if (primero && "IntersectionObserver" in window && !reduceMotion) {
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && primero._pista) { setTimeout(() => primero._pista(), 500); obs.disconnect(); }
    }, { threshold: 0.6 });
    obs.observe(primero);
  }
}

// ── carrusel de reseñas (scroll nativo con snap: en celular se desliza con el dedo) ──
const resenas = document.querySelector(".resenas-pista");
// espera a que js/resenas-verificadas.js agregue los reviews de compradores (máximo 2.5 s; en otras páginas no espera)
if (resenas && !resenas.closest("[hidden]")) Promise.resolve(window.SPECTRE_RESENAS).then(() => {
  const tarjetas = [...resenas.children];
  const flechasR = document.querySelectorAll(".resenas-flecha");
  const puntosR = document.querySelector(".resenas-puntos");
  const paso = () => tarjetas[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(resenas).columnGap) || 0);
  const visibles = () => Math.max(1, Math.round(resenas.clientWidth / paso()));
  let dots = [];

  const pintarPuntos = () => {
    const paginas = tarjetas.length - visibles() + 1;
    if (dots.length !== paginas) {
      puntosR.innerHTML = "";
      dots = Array.from({ length: paginas }, () => {
        const d = document.createElement("span");
        d.className = "carrusel-punto";
        puntosR.appendChild(d);
        return d;
      });
    }
    const i = Math.round(resenas.scrollLeft / paso());
    dots.forEach((d, k) => d.setAttribute("aria-selected", k === i ? "true" : "false"));
    flechasR[0].disabled = resenas.scrollLeft <= 2;
    flechasR[1].disabled = resenas.scrollLeft + resenas.clientWidth >= resenas.scrollWidth - 2;
  };

  flechasR.forEach((f) => f.addEventListener("click", () => {
    resenas.scrollBy({ left: Number(f.dataset.dir) * paso(), behavior: reduceMotion ? "auto" : "smooth" });
  }));
  let cuadroR = 0;
  resenas.addEventListener("scroll", () => {
    if (!cuadroR) cuadroR = requestAnimationFrame(() => { cuadroR = 0; pintarPuntos(); });
  }, { passive: true });
  window.addEventListener("resize", pintarPuntos);
  pintarPuntos();

  // carrusel paso a paso: avanza una reseña cada 3 s con el scroll nativo (en celular se desliza con el dedo
  // y cada tarjeta se acomoda sola). Tocar, deslizar o usar las flechas lo pausa unos segundos.
  // Hay tres juegos de tarjetas (clon, original, clon); al terminar un movimiento, si quedó en un clon,
  // se brinca sin animación a la tarjeta idéntica del juego original, así que el ciclo nunca se ve cortado.
  if (tarjetas.length > 1) {
    const clonar = (t) => {
      const c = t.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      c.querySelectorAll("a").forEach((x) => { x.tabIndex = -1; });
      return c;
    };
    tarjetas.forEach((t) => resenas.appendChild(clonar(t)));
    [...tarjetas].reverse().forEach((t) => resenas.prepend(clonar(t)));
    resenas.classList.add("paso-a-paso");
    resenas.closest(".resenas").classList.add("resenas-continuas");

    const INTERVALO = 3000, PAUSA = 6000;
    const ciclo = () => tarjetas.length * paso();
    const ir = (x, suave) => resenas.scrollTo({ left: x, behavior: suave && !reduceMotion ? "smooth" : "auto" });
    let enPantalla = false, tocando = false, ultimaAccion = 0, quieto = 0;
    const colocar = () => ir(ciclo(), false);
    requestAnimationFrame(colocar);
    let anchoR = window.innerWidth;
    window.addEventListener("resize", () => {
      if (window.innerWidth === anchoR) return;
      anchoR = window.innerWidth;
      colocar();
    });
    new IntersectionObserver(([e]) => { enPantalla = e.isIntersecting; }).observe(resenas);

    // al quedar quieto: volver al juego original si está en un clon
    const normalizar = () => {
      if (tocando) return;
      const c = ciclo(), x = resenas.scrollLeft;
      if (x >= 2 * c - 2) ir(x - c, false);
      else if (x < c - paso() / 2) ir(x + c, false);
    };
    resenas.addEventListener("scroll", () => {
      clearTimeout(quieto);
      quieto = setTimeout(normalizar, 160);
    }, { passive: true });

    const pausar = () => { ultimaAccion = Date.now(); };
    resenas.addEventListener("touchstart", () => { tocando = true; pausar(); }, { passive: true });
    resenas.addEventListener("touchend", () => { tocando = false; pausar(); }, { passive: true });
    resenas.addEventListener("touchcancel", () => { tocando = false; }, { passive: true });
    resenas.addEventListener("pointerdown", pausar);
    resenas.addEventListener("wheel", pausar, { passive: true });
    flechasR.forEach((f) => f.addEventListener("click", pausar));

    if (!reduceMotion) setInterval(() => {
      if (!enPantalla || tocando || document.hidden || Date.now() - ultimaAccion < PAUSA) return;
      ir(Math.round(resenas.scrollLeft / paso()) * paso() + paso(), true);
    }, INTERVALO);
  }
});

// ── la clase: montaje en loop sin sonido; se carga al acercarse y se pausa fuera de pantalla ──
const clase = document.querySelector("[data-clase]");
if (clase) {
  const v = clase.querySelector("video");
  let cargado = false;
  const cargar = () => {
    if (cargado) return;
    cargado = true;
    v.querySelectorAll("source[data-src]").forEach((s) => { s.src = s.dataset.src; });
    v.load();
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      cargar();
      if (!reduceMotion) v.play().catch(() => {
        // iPhone con ahorro de batería: arranca con el siguiente toque o clic
        const otra = () => { v.play().then(() => ["touchend", "click"].forEach((ev) => window.removeEventListener(ev, otra, true))).catch(() => {}); };
        ["touchend", "click"].forEach((ev) => window.addEventListener(ev, otra, { capture: true, passive: true }));
      });
    } else if (cargado) {
      v.pause();
    }
  }, { rootMargin: "300px 0px" }).observe(clase);
}

// ── barra de compra fija (estilo Pordoi) ──
// Dos modos según la página:
// · [data-muestra-barra] (principal): solo se ve mientras la pantalla está entre esa sección y el
//   footer; arriba (hero, looks) y al llegar al footer se esconde. No se queda "pegada".
// · [data-oculta-barra] (producto): aparece al pasar ese botón de compra y se esconde
//   mientras esté a la vista (nunca dos botones de compra juntos).
// En ambos casos se recalcula al volver a la página con "atrás" (pageshow).
const barraCompra = document.querySelector("[data-barra-compra]");
const mostrarBarra = (si) => {
  barraCompra.classList.toggle("visible", si);
  barraCompra.inert = !si; // oculta: ni foco ni lectores de pantalla
};
const desdeSeccion = document.querySelector("[data-muestra-barra]");
const disparadoresBarra = [...document.querySelectorAll("[data-oculta-barra]")];
if (barraCompra) {
  let calcular = null;
  if (desdeSeccion) {
    const pie = document.querySelector(".cierre");
    calcular = () => {
      const alto = window.innerHeight;
      const entro = desdeSeccion.getBoundingClientRect().top < alto * 0.75;
      const enPie = pie && pie.getBoundingClientRect().top < alto - 60;
      mostrarBarra(entro && !enPie);
    };
  } else if (disparadoresBarra.length) {
    calcular = () => {
      const alto = window.innerHeight;
      const algunoVisible = disparadoresBarra.some((d) => {
        const r = d.getBoundingClientRect();
        return r.bottom > 0 && r.top < alto;
      });
      mostrarBarra(!algunoVisible && disparadoresBarra[0].getBoundingClientRect().bottom < 0);
    };
  }
  if (calcular) {
    let pendiente = false;
    const programar = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { pendiente = false; calcular(); });
    };
    window.addEventListener("scroll", programar, { passive: true });
    window.addEventListener("resize", programar);
    window.addEventListener("pageshow", calcular); // volver con "atrás" (caché del navegador)
    calcular();
  }
}

// ── reveal on scroll ──
if (reduceMotion) {
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visto"));
} else {
  const obs = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("visto");
        obs.unobserve(e.target);
      }
    }),
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  document.querySelectorAll(".reveal").forEach((el) => obs.observe(el));
}

// ── al cambiar de idioma se conserva lo elegido (?edition=luts) y la sección (#looks) ──
// Se actualiza antes del clic (al tocar o enfocar): Umami abre el link con el href que tenga en ese momento.
const enlacesIdioma = [...document.querySelectorAll(".link-idioma")];
const ajustarIdioma = () => enlacesIdioma.forEach((a) => {
  const destino = new URL(a.getAttribute("href"), location.href);
  destino.search = location.search;
  destino.hash = location.hash;
  a.href = destino.pathname + destino.search + destino.hash;
});
enlacesIdioma.forEach((a) => ["pointerdown", "focus", "mouseenter"].forEach((ev) => a.addEventListener(ev, ajustarIdioma)));
ajustarIdioma();

// ── modo sin buena conexión: guarda en el teléfono lo ya visto (sw.js) ──
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
