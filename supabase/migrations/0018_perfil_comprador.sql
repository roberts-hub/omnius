-- Perfil de cada comprador para el panel /admin (sección Cuentas).
-- Solo agrega dos funciones de lectura; no crea ni modifica tablas. Igual que admin_vivo(): solo correos en public.admins.
--   admin_compradores(): una fila ligera por cuenta con compra (para ordenar la lista y mostrar país y dispositivo)
--   admin_perfil(correo): el detalle de una cuenta (compras, dispositivos, actividad, descargas, review)
-- La IP nunca sale completa: se recorta a la red (los dos primeros bloques), suficiente para ver si entra desde lugares distintos.

create or replace function public.ip_recortada(ip text) returns text
language sql immutable set search_path = public as $$
  select case
    when ip is null or ip = '' then ''
    when ip like '%:%' then array_to_string((string_to_array(ip, ':'))[1:2], ':') || ':…'
    else array_to_string((string_to_array(ip, '.'))[1:2], '.') || '.x.x'
  end
$$;

create or replace function public.admin_compradores() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.es_admin() then raise exception 'sin acceso' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'correo', u.email,
      'creada', u.created_at,
      'primera_compra', c.primera,
      'pais', c.pais,
      'canal', c.origen,
      'agente', a.agente
    ) order by u.created_at desc)
    from auth.users u
    join lateral (
      select min(creada) as primera,
        (array_agg(pais order by creada) filter (where coalesce(pais, '') <> ''))[1] as pais,
        (array_agg(origen order by creada) filter (where coalesce(origen, '') <> ''))[1] as origen
      from public.compras where user_id = u.id
    ) c on c.primera is not null
    left join lateral (select agente from public.accesos where user_id = u.id order by creada desc limit 1) a on true
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_perfil(p_correo text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  u auth.users%rowtype;
begin
  if not public.es_admin() then raise exception 'sin acceso' using errcode = '42501'; end if;
  select * into u from auth.users where lower(email) = lower(trim(p_correo)) limit 1;
  if u.id is null then return null; end if;
  return jsonb_build_object(
    'correo', u.email,
    'creada', u.created_at,
    'confirmada', u.email_confirmed_at,
    'ultima_sesion', u.last_sign_in_at,
    'compras', coalesce((
      select jsonb_agg(jsonb_build_object('edicion', edicion, 'monto', monto, 'moneda', moneda, 'creada', creada, 'pais', pais,
        'origen', origen, 'activa', activa, 'motivo', motivo, 'nombre', nombre, 'novedades', novedades) order by creada desc)
      from public.compras where user_id = u.id), '[]'::jsonb),
    'accesos', coalesce((
      select jsonb_agg(jsonb_build_object('creada', creada, 'agente', agente, 'red', public.ip_recortada(ip)) order by creada desc)
      from (select creada, agente, ip from public.accesos where user_id = u.id order by creada desc limit 60) x), '[]'::jsonb),
    'accesos_total', (select count(*) from public.accesos where user_id = u.id),
    'redes_distintas', (select count(distinct public.ip_recortada(ip)) from public.accesos where user_id = u.id),
    'descargas', coalesce((
      select jsonb_agg(jsonb_build_object('archivo', archivo, 'creada', creada) order by creada desc)
      from (select archivo, creada from public.descargas where user_id = u.id order by creada desc limit 40) x), '[]'::jsonb),
    'descargas_total', (select count(*) from public.descargas where user_id = u.id),
    'bloqueo', (select motivo from public.bloqueos where user_id = u.id),
    'review', (select jsonb_build_object('estrellas', estrellas, 'estado', estado, 'escrita', escrita)
      from public.reviews where lower(email) = lower(u.email) order by creada desc limit 1)
  );
end $$;

revoke all on function public.admin_compradores() from public, anon;
revoke all on function public.admin_perfil(text) from public, anon;
revoke all on function public.ip_recortada(text) from public, anon, authenticated;
grant execute on function public.admin_compradores() to authenticated;
grant execute on function public.admin_perfil(text) to authenticated;
