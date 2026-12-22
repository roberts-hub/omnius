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
  document.documentElement.classList.add("con-fin-ano"); // estilos de la promo (precio, nieve); la barra usa con-fin-ano-barra
  // si la página sigue abierta cuando acaba la promo, se recarga sola y todo vuelve a como era (precios normales, sin nieve ni etiquetas)
  const falta0 = VENCE - Date.now();
  if (falta0 < 2147483647) setTimeout(() => location.reload(), falta0 + 1500);

  const es = /^es/i.test(document.documentElement.lang || "");
  const T = es
    ? { titulo: "Venta de fin de año", nota: "[Código aplicado automáticamente al pagar]", corta: "[Se aplica solo al pagar]", u: ["Días", "Hrs", "Min", "Seg"], aria: "Faltan" }
    : { titulo: "End of year sale", nota: "[Code Auto Applied At Checkout]", corta: "[Auto applied at checkout]", u: ["Days", "Hrs", "Mins", "Secs"], aria: "Ends in" };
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
      const monto = "$" + (Math.round(Number(base.slice(1)) * DESCUENTO * 100) / 100).toFixed(2).replace(/\.00$/, "");
      o.dataset.ahorro = es ? `FIN DE AÑO · AHORRAS ${monto}` : `END OF YEAR · YOU SAVE ${monto}`;
      const linea = o.closest(".edicion") && o.closest(".edicion").querySelector(".edicion-precio");
      if (linea) { linea.textContent = nuevo + " "; const s = document.createElement("s"); s.className = "edicion-antes"; s.textContent = base; linea.append(s); }
    });
    const marcada = document.querySelector('[data-ediciones] input[name="edicion"]:checked');
    if (marcada) document.querySelectorAll("[data-oferta-texto]").forEach((el) => { const t = marcada.dataset[el.dataset.ofertaTexto]; if (t) el.textContent = t; });
    // etiqueta en la caja y aviso junto al botón de pago (el precio enmarcado lo hace el CSS)
    // toque de temporada en el precio: nieve muy tenue dentro del recuadro y un destello junto al precio
    const recuadro = document.querySelector(".pagina-producto .precio");
    const actual = recuadro && recuadro.querySelector(".actual");
    if (actual) {
      const nieve = document.createElement("span");
      nieve.className = "fin-ano-nieve"; nieve.setAttribute("aria-hidden", "true");
      recuadro.prepend(nieve);
      const destello = document.createElement("span");
      destello.className = "fin-ano-destello"; destello.setAttribute("aria-hidden", "true");
      destello.textContent = "✦";
      actual.after(destello);
    }
    const escena = document.querySelector(".caja-escena");
    if (escena) {
      const sello = document.createElement("span");
      sello.className = "fin-ano-sello"; sello.setAttribute("aria-hidden", "true");
      sello.textContent = es ? "Fin de año · −30%" : "End of year · −30%";
      escena.append(sello);
    }
    const boton = document.getElementById("cta-comprar");
    if (boton) {
      const aviso = document.createElement("p");
      aviso.className = "fin-ano-aplicado";
      aviso.innerHTML = es ? `<span aria-hidden="true">✓</span> Código <b>${CODIGO}</b> aplicado automáticamente al pagar` : `<span aria-hidden="true">✓</span> Code <b>${CODIGO}</b> auto applied at checkout`;
      boton.before(aviso);
    }
    // tabla comparativa
    document.querySelectorAll("th span").forEach((s) => { const n = conDescuento(s.textContent.trim()); if (n) s.textContent = n; });
  }

  // ── barra de arriba ──
  const barra = document.createElement(enCompra ? "div" : "a");
  barra.className = "fin-ano";
  if (!enCompra) { barra.href = es ? "/es/get" : "/get"; barra.dataset.umamiEvent = "fin-de-ano-barra"; }
  const celda = (u) => `<span class="fin-ano-celda"><span class="fin-ano-num">00</span><span class="fin-ano-unidad">${u}</span></span>`;
  barra.innerHTML = `<span class="fin-ano-texto"><b><span class="fin-ano-rojo">30%</span> ${T.titulo}</b><span class="fin-ano-nota"><span class="fin-ano-larga">${T.nota}</span><span class="fin-ano-corta">${T.corta}</span></span></span>
    <span class="fin-ano-reloj" role="timer">${T.u.map(celda).join('<span class="fin-ano-sep" aria-hidden="true">:</span>')}</span>`;
  const reloj = barra.querySelector(".fin-ano-reloj");
  const nums = [...barra.querySelectorAll(".fin-ano-num")];
  const pintar = () => {
    const falta = VENCE - Date.now();
    if (falta <= 0) { barra.remove(); document.documentElement.classList.remove("con-fin-ano-barra"); return false; }
    const s = Math.floor(falta / 1000), v = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
    v.forEach((n, i) => {
      const t = dos(n);
      if (nums[i].textContent !== t) {
        nums[i].textContent = t;
        nums[i].classList.remove("cambia"); void nums[i].offsetWidth; nums[i].classList.add("cambia"); // pequeño salto en cada cambio
      }
    });
    reloj.setAttribute("aria-label", `${T.aria} ${v[0]} ${es ? "días" : "days"}, ${v[1]} h ${v[2]} min`);
    return true;
  };
  const cerrar = document.createElement("button");
  cerrar.type = "button"; cerrar.className = "fin-ano-x"; cerrar.setAttribute("aria-label", es ? "Cerrar aviso" : "Close banner");
  cerrar.innerHTML = '<span aria-hidden="true">×</span>';
  cerrar.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    try { sessionStorage.setItem("spectre-fin-ano-cerrada", "1"); } catch (_) {}
    barra.remove(); document.documentElement.classList.remove("con-fin-ano-barra");
  });
  barra.append(cerrar);
  let cerrada = false;
  try { cerrada = sessionStorage.getItem("spectre-fin-ano-cerrada") === "1"; } catch (_) {}
  const poner = () => {
    if (cerrada) return;
    document.body.prepend(barra);
    document.documentElement.classList.add("con-fin-ano-barra");
    setTimeout(() => barra.classList.add("entra"), 80); // entrada: baja, brillo y números
    if (pintar()) { const t = setInterval(() => { if (!pintar()) clearInterval(t); }, 1000); }
  };
  if (document.body) poner(); else document.addEventListener("DOMContentLoaded", poner);
})();
