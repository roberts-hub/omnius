// SPECTRE · reviews de compradores en el carrusel de reseñas de la landing, con la misma tarjeta que las de los creadores.
// Los escriben los compradores con el link del correo de los 7 días y solo salen los que Roberto publica en
// /admin → Reviews (función pública reviews_publicos de Supabase, sin correos). Se agregan al inicio del
// carrusel ANTES de que js/main.js lo arme (main.js espera a window.SPECTRE_RESENAS, máximo 2.5 s).
(() => {
  const CFG = window.SPECTRE_CUENTAS;
  const pista = document.querySelector(".resenas-pista");
  if (!CFG || !pista) return;
  const es = /^es/i.test(document.documentElement.lang || "");
  const TXT = es
    ? { estrellas: (n) => `${n} de 5 estrellas` }
    : { estrellas: (n) => `${n} out of 5 stars` };
  let cerrado = false;

  const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  // título como el de las reseñas de creadores: la primera frase de su propio texto, si es corta
  const titulo = (t) => {
    const f = String(t || "").trim().replace(/[ \t]+/g, " ").split(/(?<=[.!?¡¿,;:\n])\s|[\n]/)[0].replace(/[.,;:\s]+$/, "").trim();
    return f.length >= 12 && f.length <= 60 ? f.charAt(0).toUpperCase() + f.slice(1) : "";
  };
  const iniciales = (n) => String(n || "").trim().split(/\s+/).slice(0, 2).map((p) => p[0] || "").join("").toUpperCase() || "·";

  // misma tarjeta que las reseñas de creadores (foto de Instagram, nombre, @usuario, estrellas, título y texto):
  // sin etiqueta de "verificado" ni país, para que todas se vean iguales
  function tarjeta(r) {
    const fig = el("figure", "resena resena-verificada");
    const autor = el("figcaption", "resena-autor");
    // con Instagram, el nombre lleva a su perfil (como las reseñas de los creadores)
    const ig = /^[a-z0-9._]{1,30}$/.test(r.instagram || "") ? r.instagram : "";
    const perfil = el(ig ? "a" : "span", "resena-perfil");
    if (ig) {
      perfil.href = "https://www.instagram.com/" + ig + "/";
      perfil.target = "_blank"; perfil.rel = "noopener nofollow ugc";
      perfil.dataset.umamiEvent = "resena-instagram";
    }
    let avatar;
    if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.foto || "")) {
      avatar = el("img", "resena-avatar");
      avatar.src = r.foto; avatar.alt = ""; avatar.width = 44; avatar.height = 44; avatar.loading = "lazy";
    } else {
      avatar = el("span", "resena-avatar resena-iniciales", iniciales(r.nombre));
      avatar.setAttribute("aria-hidden", "true");
    }
    const quien = el("span", "resena-quien");
    quien.append(el("span", "resena-nombre", r.nombre));
    if (ig) quien.append(el("span", "resena-ig", "@" + ig));
    perfil.append(avatar, quien);
    autor.append(perfil);
    const n = Math.max(1, Math.min(5, Number(r.estrellas) || 5));
    const estrellas = el("p", "resena-estrellas", "★".repeat(n));
    if (n < 5) estrellas.append(el("span", "resena-estrella-vacia", "★".repeat(5 - n)));
    estrellas.setAttribute("aria-label", TXT.estrellas(n));
    const texto = el("blockquote", "resena-texto", r.texto);
    fig.append(autor, estrellas);
    const t = titulo(r.texto);
    if (t) fig.append(el("p", "resena-titulo", t));
    fig.append(texto);
    return fig;
  }

  function insertar(d) {
    if (cerrado || !d || !Array.isArray(d.lista) || !d.lista.length) return;
    const primera = pista.firstElementChild;
    for (const r of d.lista) pista.insertBefore(tarjeta(r), primera);
  }

  const carga = fetch(`${CFG.url}/rest/v1/rpc/reviews_publicos`, {
    method: "POST",
    headers: { apikey: CFG.llave, Authorization: "Bearer " + CFG.llave, "Content-Type": "application/json" },
    body: "{}",
  }).then((r) => (r.ok ? r.json() : null)).then(insertar).catch(() => {});
  // si Supabase tarda, el carrusel arranca igual con las reseñas de siempre (y ya no se agregan tarjetas)
  window.SPECTRE_RESENAS = Promise.race([carga, new Promise((ok) => setTimeout(ok, 2500))]).then(() => { cerrado = true; });
})();
