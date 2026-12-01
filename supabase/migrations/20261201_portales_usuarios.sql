-- Explorar: acceso por usuario a cada portal.
-- Regla: público → todos · privado → solo su área + los usuarios listados acá (los admins ven todo).
alter table portales_config add column if not exists usuarios_ids uuid[] not null default '{}';
