import { supabase } from './supabase';

// ── Deduplicación por ciclo de guardado ────────────────────────────────────────
// Si el mismo usuario ya recibió un email para este hallazgo en los últimos 10s
// (ej. porque está asignado a dos roles), se omite el email duplicado pero
// la notificación interna (nc_notificaciones) se inserta igual.
const _emailedInCycle = new Map(); // hallazgoId → Set<userId>

function _markEmailed(hallazgoId, userIds) {
  if (!_emailedInCycle.has(hallazgoId)) {
    _emailedInCycle.set(hallazgoId, new Set());
    setTimeout(() => _emailedInCycle.delete(hallazgoId), 10_000);
  }
  const set = _emailedInCycle.get(hallazgoId);
  userIds.forEach(id => set.add(id));
}

function _filterNotYetEmailed(hallazgoId, userIds) {
  const set = _emailedInCycle.get(hallazgoId);
  if (!set) return userIds;
  return userIds.filter(id => !set.has(id));
}

// ── notificarAsignacion ────────────────────────────────────────────────────────

/**
 * Inserta notificaciones NC para usuarios recién asignados a un rol
 * y despacha un email via la Edge Function send-nc-email.
 *
 * @param {object} opts
 * @param {string}   opts.hallazgoId
 * @param {string}   opts.hallazgoNumero  - e.g. "NC-2026-001"
 * @param {string}   opts.tipo            - ver TIPOS_NC abajo
 * @param {string[]} opts.newIds          - IDs de usuarios ahora asignados
 * @param {string[]} opts.prevIds         - IDs de usuarios que ya estaban asignados
 */
export async function notificarAsignacion({ hallazgoId, hallazgoNumero, tipo, newIds, prevIds = [] }) {
  const added = newIds.filter(id => !prevIds.includes(id));
  if (added.length === 0) return;

  const rows = added.map(user_id => ({
    user_id,
    hallazgo_id: hallazgoId,
    tipo,
    hallazgo_numero: hallazgoNumero,
    leida: false,
  }));

  const { error } = await supabase.from('nc_notificaciones').insert(rows);
  if (error) console.error('[notif] insert error:', error.message);

  // Dedup: solo enviar email a usuarios que no fueron ya notificados en este ciclo
  const toEmail = _filterNotYetEmailed(hallazgoId, added);
  if (toEmail.length === 0) return;
  _markEmailed(hallazgoId, toEmail);

  supabase.functions
    .invoke('send-nc-email', {
      body: { userIds: toEmail, hallazgoNumero, tipo, hallazgoId },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] email invoke failed:', err?.message));
}

// ── notificarCambioEstadoHallazgo ──────────────────────────────────────────────

/**
 * Notifica a todos los asignados a un hallazgo cuando cambia de paso o se cierra.
 * @param {'avance'|'cerrado'|'verif_aprobada'|'verif_rechazada'} evento
 * @param {string[]} userIds - todos los IDs de personas asignadas al hallazgo
 */
export function notificarCambioEstadoHallazgo({ hallazgoId, hallazgoNumero, evento, nuevoPaso, userIds }) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return;
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'nc_estado', userIds: ids, hallazgoNumero, evento, nuevoPaso, hallazgoId },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] estado email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] estado invoke failed:', err?.message));
}

// ── notificarDocumentoSGI ──────────────────────────────────────────────────────

/**
 * Envía email al responsable de un documento SGI cuando cambia el estado de su versión.
 * @param {'pendiente_aprobacion'|'aprobado'|'rechazado'} evento
 */
export function notificarDocumentoSGI({ userId, documentoTitulo, versionNumero, evento, documentoId }) {
  if (!userId) return;
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'sgi', userId, documentoTitulo, versionNumero, evento, documentoId },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] sgi email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] sgi invoke failed:', err?.message));
}

// ── notificarCircuitoSGI ───────────────────────────────────────────────────────

/**
 * Avisa a quien corresponda según el paso del circuito de aprobación SGI.
 * La Edge Function resuelve destinatarios con la config de Admin › SGI y verifica
 * que el evento coincida con el estado real de la versión.
 * @param {'revision_pendiente'|'pendiente_aprobacion'|'aprobado'|'rechazado'} evento
 */
export function notificarCircuitoSGI({ versionId, evento }) {
  if (!versionId || !evento) return;
  supabase.functions
    .invoke('send-nc-email', { body: { notifType: 'sgi_circuito', versionId, evento } })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] sgi circuito email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] sgi circuito invoke failed:', err?.message));
}

// ── notificarDocumentoPublicado ────────────────────────────────────────────────

/**
 * Avisa por email a todos los usuarios que una versión SGI quedó vigente.
 * La Edge Function lee los datos de la DB, aplica la config de Admin › SGI
 * (on/off, nuevos/revisiones, confidenciales) y evita envíos duplicados.
 */
export function notificarDocumentoPublicado({ versionId }) {
  if (!versionId) return;
  supabase.functions
    .invoke('send-nc-email', { body: { notifType: 'sgi_publicado', versionId } })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] sgi publicado email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] sgi publicado invoke failed:', err?.message));
}

// ── notificarEventoDifusion ────────────────────────────────────────────────────

/**
 * Difunde por email un Evento recién cargado a la lista configurada en Admin › SGI.
 * La Edge Function lee los datos y destinatarios de la DB y evita reenvíos.
 */
export function notificarEventoDifusion({ incidenteId }) {
  if (!incidenteId) return;
  supabase.functions
    .invoke('send-nc-email', { body: { notifType: 'inc_evento', incidenteId } })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] evento difusion email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] evento difusion invoke failed:', err?.message));
}

// ── notificarAccionIncidente ───────────────────────────────────────────────────

/**
 * Envía email al responsable de una acción correctiva en un incidente.
 */
export function notificarAccionIncidente({ userId, incidenteNumero, accionDescripcion, incidenteId }) {
  if (!userId) return;
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'inc', userId, incidenteNumero, accionDescripcion, incidenteId },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] inc email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] inc invoke failed:', err?.message));
}

// ── notificarNuevoCurso ────────────────────────────────────────────────────────

/**
 * Envía email a todos los usuarios que coinciden con las reglas de visibilidad
 * de un curso recién publicado.
 * @param {object[]} visRules       - reglas de visibilidad [{ campo, valor }]
 * @param {object[]} destinatarios  - destinatarios directos [{ user_id }]
 */
export function notificarNuevoCurso({ cursoTitulo, cursoId, visRules = [], destinatarios = [] }) {
  const destinatariosIds = destinatarios.map(d => d.user_id).filter(Boolean);
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'curso', cursoTitulo, cursoId, visRules, destinatariosIds },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] curso email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] curso invoke failed:', err?.message));
}

// ── notificarNuevoEvento ───────────────────────────────────────────────────────

/**
 * Envía email a todos los usuarios que coinciden con las reglas de visibilidad
 * de un evento recién publicado.
 * @param {object[]} visRules - reglas de visibilidad [{ campo, valor }]
 */
export function notificarNuevoEvento({ eventoTitulo, eventoId, eventoFecha, visRules = [] }) {
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'evento', eventoTitulo, eventoId, eventoFecha, visRules },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] evento email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] evento invoke failed:', err?.message));
}

// ── notificarNuevaPublicacion ──────────────────────────────────────────────────

/**
 * Envía email a todos los usuarios cuando se crea un anuncio o se sube una foto en Social.
 * @param {'anuncio'|'foto'} tipo
 */
export function notificarNuevaPublicacion({ titulo, tipo, id, testEmail } = {}) {
  supabase.functions
    .invoke('send-nc-email', {
      body: { notifType: 'publicacion', titulo, tipo, id, ...(testEmail ? { testEmail } : {}) },
    })
    .then(({ error: fnErr }) => {
      if (fnErr) console.warn('[notif] publicacion email error:', fnErr.message);
    })
    .catch(err => console.warn('[notif] publicacion invoke failed:', err?.message));
}

// ── Constantes ─────────────────────────────────────────────────────────────────

export const TIPOS_NC = {
  emisor:               { label: 'Emisor del Hallazgo',              subtitulo: (n) => `Fuiste asignado como emisor en ${n}` },
  auditor:              { label: 'Auditor',                          subtitulo: (n) => `Fuiste asignado como auditor en ${n}` },
  responsable_proceso:  { label: 'Responsable del Proceso',          subtitulo: (n) => `Fuiste asignado como responsable del proceso en ${n}` },
  responsable_analisis: { label: 'Responsable de Análisis',          subtitulo: (n) => `Fuiste asignado como responsable del análisis en ${n}` },
  participante_analisis:{ label: 'Participante del Análisis',        subtitulo: (n) => `Fuiste incluido en el equipo de análisis de ${n}` },
  responsable_verif:    { label: 'Verificación de Eficacia',         subtitulo: (n) => `Fuiste asignado para verificar la eficacia de ${n}` },
  responsable_accion:   { label: 'Responsable de Acción Correctiva', subtitulo: (n) => `Se te asignó una acción correctiva en ${n}` },
};
