-- Ciudad y equipo de cada compra AL INSTANTE: /gracias (js/visita-compra.js) manda ciudad/estado/país (por IP, con GeoJS),
-- idioma, pantalla y zona horaria; el navegador sale del encabezado User-Agent. Se guarda una sola vez por compra y solo
-- si esa compra existe y es reciente (nadie puede llenar la tabla con basura). visita_de_compra() junta esto con lo de
-- Umami (cada hora). Solo agrega una tabla y funciones; no toca compras ni las funciones del webhook.

create table if not exists public.compras_visitas (
  sesion text primary key check (sesion ~ '^cs_(live|test)_[A-Za-z0-9]{10,200}$'),
  ciudad text check (length(ciudad) <= 80),
  region text check (length(region) <= 80),
  pais text check (pais ~ '^[A-Z]{2}$'),
  idioma text check (length(idioma) <= 20),
  pantalla text check (pantalla ~ '^[0-9]{2,5}x[0-9]{2,5}$'),
  zona text check (length(zona) <= 60),
  agente text check (length(agente) <= 400),
  creada timestamptz not null default now()
);
alter table public.compras_visitas enable row level security; -- sin políticas: nadie la lee desde fuera
revoke all on public.compras_visitas from anon, authenticated;
grant all on public.compras_visitas to service_role;

create or replace function public.registrar_visita_compra(p_sesion text, p_ciudad text, p_region text, p_pais text,
  p_idioma text, p_pantalla text, p_zona text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  ua text;
begin
  if p_sesion is null or p_sesion !~ '^cs_(live|test)_[A-Za-z0-9]{10,200}$' then return false; end if;
  -- solo compras reales y recientes (la página de gracias se abre justo después de pagar)
  if not exists (select 1 from public.compras where stripe_session = p_sesion and creada > now() - interval '2 days') then
    return false;
  end if;
  begin ua := left(current_setting('request.headers', true)::json->>'user-agent', 400); exception when others then ua := null; end;
  insert into public.compras_visitas (sesion, ciudad, region, pais, idioma, pantalla, zona, agente)
  values (p_sesion, nullif(left(trim(p_ciudad), 80), ''), nullif(left(trim(p_region), 80), ''),
    case when p_pais ~ '^[A-Z]{2}$' then p_pais end, nullif(left(trim(p_idioma), 20), ''),
    case when p_pantalla ~ '^[0-9]{2,5}x[0-9]{2,5}$' then p_pantalla end, nullif(left(trim(p_zona), 60), ''), ua)
  on conflict (sesion) do nothing; -- la primera visita es la del comprador
  return true;
end $$;
revoke all on function public.registrar_visita_compra(text, text, text, text, text, text, text) from public;
grant execute on function public.registrar_visita_compra(text, text, text, text, text, text, text) to anon, authenticated;

-- lo de /gracias (al instante) manda sobre lo de Umami (cada hora); Umami agrega dispositivo, sistema y visitas
create or replace function public.visita_de_compra(p_sesion text) returns jsonb
language sql stable security definer set search_path = public as $$
  select nullif(
    coalesce((select e - 'sesion' from public.metricas_archivos m, jsonb_array_elements(m.datos) e
              where m.nombre = 'compras_umami' and p_sesion is not null and e->>'sesion' = p_sesion limit 1), '{}'::jsonb)
    || coalesce((select jsonb_strip_nulls(jsonb_build_object('ciudad', v.ciudad, 'region', v.region, 'pais', v.pais,
              'idioma', v.idioma, 'pantalla', v.pantalla, 'zona', v.zona, 'agente', v.agente, 'al_instante', true))
              from public.compras_visitas v where v.sesion = p_sesion), '{}'::jsonb),
    '{}'::jsonb)
$$;
revoke all on function public.visita_de_compra(text) from public, anon, authenticated;
