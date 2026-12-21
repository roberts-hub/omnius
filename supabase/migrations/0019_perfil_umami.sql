-- Perfil del comprador: agrega la visita de Umami de cada compra (ciudad, región, dispositivo, sistema, navegador, idioma, pantalla).
-- La tarea de cada hora la deja en public.metricas_archivos (nombre 'compras_umami'), ligada por el session_id de Stripe que
-- trae /gracias. Solo reemplaza las dos funciones de 0018; no crea ni modifica tablas.

create or replace function public.visita_de_compra(p_sesion text) returns jsonb
language sql stable security definer set search_path = public as $$
  select e - 'sesion'
  from public.metricas_archivos m, jsonb_array_elements(m.datos) e
  where m.nombre = 'compras_umami' and p_sesion is not null and e->>'sesion' = p_sesion
  limit 1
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
      'agente', a.agente,
      'ciudad', v.visita->>'ciudad',
      'region', v.visita->>'region'
    ) order by u.created_at desc)
    from auth.users u
    join lateral (
      select min(creada) as primera,
        (array_agg(pais order by creada) filter (where coalesce(pais, '') <> ''))[1] as pais,
        (array_agg(origen order by creada) filter (where coalesce(origen, '') <> ''))[1] as origen
      from public.compras where user_id = u.id
    ) c on c.primera is not null
    left join lateral (select agente from public.accesos where user_id = u.id order by creada desc limit 1) a on true
    left join lateral (
      select public.visita_de_compra(stripe_session) as visita from public.compras
      where user_id = u.id and public.visita_de_compra(stripe_session) is not null order by creada desc limit 1
    ) v on true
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
        'origen', origen, 'activa', activa, 'motivo', motivo, 'nombre', nombre, 'novedades', novedades,
        'visita', public.visita_de_compra(stripe_session)) order by creada desc)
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

revoke all on function public.visita_de_compra(text) from public, anon, authenticated;
revoke all on function public.admin_compradores() from public, anon;
revoke all on function public.admin_perfil(text) from public, anon;
grant execute on function public.admin_compradores() to authenticated;
grant execute on function public.admin_perfil(text) to authenticated;
