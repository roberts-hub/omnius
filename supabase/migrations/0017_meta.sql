-- Meta Pixel + Conversions API (CAPI). Solo AGREGA tablas y una función: no toca ninguna tabla existente.
--
-- meta_visitas: lo que el navegador manda al hacer clic en "comprar" (cookies _fbp/_fbc de Meta, página, edición) más la
--   IP y el navegador que ve el servidor. Viaja a Stripe solo como un id ("m_…" dentro de client_reference_id) y el
--   servidor lo usa para que Meta reconozca la compra. Se borra solo a los 30 días.
-- meta_eventos_enviados: cada evento ya mandado a Meta por el servidor (Stripe puede repetir el mismo pago: así no se
--   manda dos veces).
-- Nadie las lee desde el navegador (RLS activo y sin políticas): solo las funciones del servidor con la llave de servicio.

create table if not exists public.meta_visitas (
  id text primary key check (id ~ '^m_[A-Za-z0-9]{8,40}$'),
  fbp text check (fbp is null or length(fbp) <= 200),
  fbc text check (fbc is null or length(fbc) <= 500),
  ip text check (ip is null or length(ip) <= 64),
  ua text check (ua is null or length(ua) <= 500),
  url text check (url is null or length(url) <= 500),
  edicion text check (edicion is null or edicion in ('full', 'luts')),
  creada timestamptz not null default now()
);
create index if not exists meta_visitas_creada on public.meta_visitas (creada);
alter table public.meta_visitas enable row level security;
revoke all on public.meta_visitas from anon, authenticated;
grant select, insert, update, delete on public.meta_visitas to service_role;

create table if not exists public.meta_eventos_enviados (
  event_id text primary key check (length(event_id) <= 120),
  evento text not null check (evento in ('InitiateCheckout', 'Purchase')),
  enviado timestamptz not null default now(),
  ok boolean,
  error text check (error is null or length(error) <= 300)
);
create index if not exists meta_eventos_enviados_enviado on public.meta_eventos_enviados (enviado);
alter table public.meta_eventos_enviados enable row level security;
revoke all on public.meta_eventos_enviados from anon, authenticated;
grant select, insert, update, delete on public.meta_eventos_enviados to service_role;

-- Para el panel /admin: cuántos eventos llegaron a Meta (hoy y 7 días) y cuántos fallaron. Solo cuentas en public.admins.
create or replace function public.admin_meta()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hoy timestamptz := date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
begin
  if not public.es_admin() then
    raise exception 'sin acceso' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'hoy', jsonb_build_object(
      'checkout', (select count(*) from public.meta_eventos_enviados where evento = 'InitiateCheckout' and ok and enviado >= hoy),
      'compras', (select count(*) from public.meta_eventos_enviados where evento = 'Purchase' and ok and enviado >= hoy)),
    'dias7', jsonb_build_object(
      'checkout', (select count(*) from public.meta_eventos_enviados where evento = 'InitiateCheckout' and ok and enviado >= now() - interval '7 days'),
      'compras', (select count(*) from public.meta_eventos_enviados where evento = 'Purchase' and ok and enviado >= now() - interval '7 days')),
    'fallos7', (select count(*) from public.meta_eventos_enviados where ok is not true and enviado >= now() - interval '7 days'),
    'ultimo', (select max(enviado) from public.meta_eventos_enviados where ok)
  );
end;
$$;
revoke all on function public.admin_meta() from public, anon;
grant execute on function public.admin_meta() to authenticated;
