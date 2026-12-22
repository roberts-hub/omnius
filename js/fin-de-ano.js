// SPECTRE · promo de fin de año: 30% en Full System y LUT Pack hasta que empieza el 1 de enero de 2027 (00:00 hora de México).
// · Barra delgada arriba (color hueso de SPECTRE) con cuenta regresiva; lleva a la página de compra.
// · En /get los precios se muestran ya con el 30% (el de siempre tachado).
// · El código YEAREND30 viaja solo al pago de Stripe (js/main.js → prefilled_promo_code); si la persona trae su
//   propio código por link, manda el suyo. Al vencer, todo vuelve solo a como estaba (no hay que tocar nada).
(() => {
  const CODIGO = "YEAREND30";
  const VENCE = Date.parse("2027-01-01T06:00:00Z"); // 1 ene 2027 00:00 en Ciudad de México
  const DESCUENTO = 0.3;
  if (Date.now() >= VENCE || navigator.webdriver) return;
  window.SPECTRE_PROMO = { codigo: CODIGO, vence: VENCE };

  const es = /^es/i.test(document.documentElement.lang || "");
  const T = es
    ? { titulo: "Fin de año", oferta: "30% en todo SPECTRE", nota: "Se aplica solo al pagar", d: "d", aria: "Faltan" }
    : { titulo: "End of year", oferta: "30% off all of SPECTRE", nota: "Applied automatically at checkout", d: "d", aria: "Ends in" };
  const enCompra = !!document.querySelector("[data-ediciones]");
  const dos = (n) => String(n).padStart(2, "0");

  // ── precios con descuento en la página de compra ──
  const conDescuento = (txt) => {
    const m = String(txt || "").match(/^\$(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const v = Math.round(Number(m[1]) * (1 - DESCUENTO) * 100) / 100;
    return "$" + (Number.isInteger(v) ? v : v.toFixed(2));
  };
  if (enCompra) {
    document.querySelectorAll('[data-ediciones] input[name="edicion"]').forEach((o) => {
      const base = o.dataset.precio;
      const nuevo = conDescuento(base);
      if (!nuevo) return;
      o.dataset.precio = nuevo;
      o.dataset.anterior = base;
      o.dataset.ahorro = es ? "FIN DE AÑO · 30% MENOS" : "END OF YEAR · 30% OFF";
      const linea = o.closest(".edicion") && o.closest(".edicion").querySelector(".edicion-precio");
      if (linea) { linea.textContent = nuevo + " "; const s = document.createElement("s"); s.className = "edicion-antes"; s.textContent = base; linea.append(s); }
    });
    const marcada = document.querySelector('[data-ediciones] input[name="edicion"]:checked');
    if (marcada) document.querySelectorAll("[data-oferta-texto]").forEach((el) => { const t = marcada.dataset[el.dataset.ofertaTexto]; if (t) el.textContent = t; });
    // tabla comparativa
    document.querySelectorAll("th span").forEach((s) => { const n = conDescuento(s.textContent.trim()); if (n) s.textContent = n; });
  }

  // ── barra de arriba ──
  const barra = document.createElement(enCompra ? "div" : "a");
  barra.className = "fin-ano";
  if (!enCompra) { barra.href = es ? "/es/get" : "/get"; barra.dataset.umamiEvent = "fin-de-ano-barra"; }
  barra.innerHTML = `<span class="fin-ano-texto"><b>${T.titulo}</b><span class="fin-ano-punto" aria-hidden="true">·</span><span>${T.oferta}</span><span class="fin-ano-nota">${T.nota}</span></span>
    <span class="fin-ano-reloj" role="timer"></span>`;
  const reloj = barra.querySelector(".fin-ano-reloj");
  const pintar = () => {
    const falta = VENCE - Date.now();
    if (falta <= 0) { barra.remove(); document.documentElement.classList.remove("con-fin-ano"); return false; }
    const s = Math.floor(falta / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    reloj.textContent = `${d}${T.d} ${dos(h)}:${dos(m)}:${dos(x)}`;
    reloj.setAttribute("aria-label", `${T.aria} ${d} ${es ? "días" : "days"}, ${h} h ${m} min`);
    return true;
  };
  const poner = () => {
    document.body.prepend(barra);
    document.documentElement.classList.add("con-fin-ano");
    if (pintar()) { const t = setInterval(() => { if (!pintar()) clearInterval(t); }, 1000); }
  };
  if (document.body) poner(); else document.addEventListener("DOMContentLoaded", poner);
})();
