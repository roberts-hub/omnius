-- Reviews de compradores iguales a las de los creadores: foto de perfil de Instagram.
-- La tarea de cada hora (herramientas/fotos-resenas.mjs) baja la foto pública de cada review publicado que trae
-- Instagram y la guarda aquí, chica (96 px, JPEG en base64). reviews_publicos la entrega como 'foto'.
-- Solo agrega una tabla nueva y reemplaza reviews_publicos (mismos campos de antes + foto); no toca public.reviews.

create table if not exists public.resenas_fotos (
  instagram text primary key check (instagram ~ '^[a-z0-9._]{1,30}$'),
  foto text not null check (foto like 'data:image/jpeg;base64,%' and length(foto) < 60000),
  actualizada timestamptz not null default now()
);
alter table public.resenas_fotos enable row level security; -- sin políticas: solo la llave de servicio
revoke all on public.resenas_fotos from anon, authenticated;
grant all on public.resenas_fotos to service_role;

create or replace function public.reviews_publicos() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', count(*),
    'promedio', round(avg(estrellas)::numeric, 1),
    'lista', coalesce(jsonb_agg(jsonb_build_object(
        'nombre', nombre, 'instagram', instagram, 'pais', pais, 'estrellas', estrellas, 'texto', texto,
        'producto', producto, 'fecha', to_char(coalesce(escrita, aprobada), 'YYYY-MM-DD'),
        'foto', (select f.foto from public.resenas_fotos f where f.instagram = a.instagram))
      order by aprobada desc), '[]'::jsonb)
  )
  from (select * from public.reviews where estado = 'aprobado' order by aprobada desc limit 60) a;
$$;
revoke all on function public.reviews_publicos() from public;
grant execute on function public.reviews_publicos() to anon, authenticated;

-- para la tarea: qué reviews publicados tienen Instagram y todavía no tienen foto
create or replace function public.resenas_sin_foto() returns setof text
language sql stable security definer set search_path = public as $$
  select distinct r.instagram from public.reviews r
  where r.estado = 'aprobado' and r.instagram ~ '^[a-z0-9._]{1,30}$'
    and not exists (select 1 from public.resenas_fotos f where f.instagram = r.instagram and f.actualizada > now() - interval '30 days');
$$;
revoke all on function public.resenas_sin_foto() from public, anon, authenticated;
grant execute on function public.resenas_sin_foto() to service_role;
