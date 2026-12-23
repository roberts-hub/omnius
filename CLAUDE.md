# SPECTRE (spectrecolor.com)

Tienda de LUTs y PowerGrade. Sitio estático en GitHub Pages, sin build. Antes se llamaba OMNIUS; por eso la carpeta y el repo son `omnius`.

- Todo el proyecto explicado: `COMO-FUNCIONA.md` (las ACTUALIZACIONES del inicio mandan sobre lo de abajo).
- Dónde se cambia cada cosa: tabla de `README.md`. Pagos: `PAGOS.md`.

## Publicar

1. `git pull` antes de editar. Nunca `push --force`.
2. Si cambió CSS, JS o imágenes, subir el `?v=` (comando en `COMO-FUNCIONA.md`, sección 13).
3. Si cambió `index.html` o `get.html`: `python3 herramientas/es/generar.py`. `/es/` se genera, no se edita a mano; sus textos están en `herramientas/es/textos.json`.
4. `git add` de archivos concretos, commit y `git push`. Publica en 1 a 10 minutos.

## Está listo cuando

- Se ve bien en celular (375 px) y computadora, en inglés y en español, sin scroll horizontal.
- La consola del navegador no muestra errores.
- Ya se revisó en vivo, no solo en local.

## No se rompe

- El repo es PÚBLICO. Contraseñas, llaves y contenido de pago viven en `privado/`, que nunca se sube ni se muestra.
- No tocar precios, links de Stripe, Supabase ni DNS sin que Roberto lo pida.
- El correo de compra sale al instante, a cualquier hora. No ponerle horario.
- Correos a clientes: solo borradores, firmados "SPECTRE Team".
- Reseñas solo reales.

## Diseño

- Premium, minimalista y directo. Archivo + IBM Plex Mono; colores en `COMO-FUNCIONA.md`, sección 15.
- El video del hero es el protagonista: no oscurecerlo, viñeta mínima y degradado solo abajo.
- Sin cursivas serif.
