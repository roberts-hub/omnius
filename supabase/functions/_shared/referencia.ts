// SPECTRE · lectura del client_reference_id que el sitio manda a Stripe en los Payment Links.
// Formatos posibles (Stripe solo permite letras, números, "-" y "_", hasta 200 caracteres):
//   "src_youtube_video_masterclass"            → canal de origen (como siempre)
//   "src_youtube_video_masterclass__m_Ab12…"   → canal + id de visita de Meta (solo si el pixel está activo y hay permiso)
//   "m_Ab12…"                                  → solo id de visita (visita directa)
//   "<uuid de la cuenta>"                      → link de upgrade desde el área de miembros (no lleva nada de Meta)
// Sin dependencias ni variables de entorno: lo usan stripe-webhook y meta-capi, y lo prueban los tests.

const SEPARADOR = "__m_";

export function separarReferencia(ref: unknown): { origen: string | null; visita: string | null } {
  const texto = String(ref ?? "").trim();
  let base = texto;
  let visita: string | null = null;
  const i = texto.indexOf(SEPARADOR);
  if (i >= 0) {
    base = texto.slice(0, i);
    visita = "m_" + texto.slice(i + SEPARADOR.length);
  } else if (texto.startsWith("m_")) {
    base = "";
    visita = texto;
  }
  if (visita && !/^m_[A-Za-z0-9]{8,40}$/.test(visita)) visita = null;
  // mismo criterio que el webhook usaba antes de Meta: "src_" + hasta 120 caracteres → se guarda sin el "src_"
  const origen = /^src_[a-z0-9_-]{1,120}$/i.test(base) ? base.slice(4) : null;
  return { origen, visita };
}

// Upgrade: el área de miembros manda el id de la cuenta (uuid). El link del upgrade NO lleva nada de Meta (/access no
// carga el pixel), pero por seguridad también se corta "__m_…" por si algún día llegara así.
export function cuentaDeReferencia(ref: unknown): string {
  return String(ref ?? "").trim().split(SEPARADOR)[0];
}
