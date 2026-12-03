-- Historial de la difusión de Eventos: resultado de cada envío
-- ({ sent, failed, destinatarios, fotos, adjuntos, no_incluidos }), visible en Admin › SGI.
alter table inc_incidentes add column if not exists difusion_resultado jsonb;
