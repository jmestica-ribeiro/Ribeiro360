-- Borrado de Incidentes y Hallazgos (NC) para los administradores de SGI.
-- Administrador de SGI = role admin/superadmin, o 'sgi' dentro de profiles.admin_tabs
-- (misma regla que isSgiWriter en el front, src/contexts/AuthContext.jsx).
-- Las tablas hijas (acciones, hitos, 5P, timeline, adjuntos, causas, equipo, verificación,
-- notificaciones) tienen FK ON DELETE CASCADE, y el cascade no pasa por RLS.

create or replace function public.is_sgi_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from profiles
     where id = auth.uid()
       and coalesce(is_active, true)
       and (role in ('admin', 'superadmin') or 'sgi' = any(coalesce(admin_tabs, '{}')))
  );
$$;

grant execute on function public.is_sgi_admin() to authenticated;

drop policy if exists "inc_incidentes: eliminar solo admin" on inc_incidentes;
drop policy if exists "inc_incidentes: eliminar admin sgi" on inc_incidentes;
create policy "inc_incidentes: eliminar admin sgi" on inc_incidentes
  for delete to authenticated using (public.is_sgi_admin());

drop policy if exists nc_hall_delete on nc_hallazgos;
create policy nc_hall_delete on nc_hallazgos
  for delete to authenticated using (public.is_sgi_admin());
