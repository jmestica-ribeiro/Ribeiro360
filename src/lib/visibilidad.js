/**
 * Devuelve true si el perfil tiene un puesto de gerencia
 * ("Gerente", "Gerente General", "Gerente RRHH", etc.) y está activo.
 */
export function isGerente(profile) {
  if (!profile || profile.is_active === false) return false;
  return /^\s*gerente\b/i.test(profile.job_title ?? '');
}

/**
 * ¿El perfil puede entrar a un portal de Explorar?
 * Admins: todos · Público: todos · Privado: su propia área + los usuarios habilitados.
 * @param {object|null} profile
 * @param {string} departamento - clave del portal
 * @param {{ publico?: boolean, usuarios_ids?: string[] }|undefined} cfg - fila de portales_config
 * @param {string[]} [areas] - departamentos que cuentan como propios del portal (por defecto, la clave)
 */
export function puedeVerPortal(profile, departamento, cfg, areas = [departamento]) {
  if (!profile) return false;
  if (profile.role === 'admin' || profile.role === 'superadmin') return true;
  if (cfg?.publico) return true;
  const miArea = (profile.department ?? '').trim().toLowerCase();
  if (miArea && areas.some(a => a.trim().toLowerCase() === miArea)) return true;
  return (cfg?.usuarios_ids ?? []).includes(profile.id);
}

/**
 * Devuelve true si el perfil puede revisar documentos SGI (paso 2 del circuito),
 * según la config de Admin › SGI: área revisora completa + revisores adicionales.
 * @param {object|null} profile
 * @param {{ revisor_departamento?: string, revisores_ids?: string[] }|null} circuito - opciones del circuito
 */
export function isRevisorSgi(profile, circuito) {
  if (!profile || profile.is_active === false) return false;
  const area = (circuito?.revisor_departamento ?? 'CMASS').trim().toLowerCase();
  if (area && (profile.department ?? '').trim().toLowerCase() === area) return true;
  return (circuito?.revisores_ids ?? []).includes(profile.id);
}

/**
 * Devuelve true si el perfil del usuario satisface TODAS las reglas de visibilidad.
 * Un array vacío de reglas significa visible para todos.
 *
 * @param {Array<{campo: string, valor: string}>} rules
 * @param {object|null} profile
 */
export function visMatchesProfile(rules, profile) {
  if (!rules || rules.length === 0) return true;
  return rules.every(r => {
    const v = profile?.[r.campo];
    return v && v.toLowerCase() === r.valor.toLowerCase();
  });
}

/**
 * Devuelve true si el usuario puede ver un curso, chequeando tanto
 * destinatarios directos como reglas de visibilidad por perfil.
 *
 * @param {string} courseId
 * @param {Set<string>} destCursoIds - IDs de cursos donde el usuario es destinatario directo
 * @param {Array} visRules - todas las reglas de visibilidad (se filtran por courseId)
 * @param {object|null} profile
 */
export function courseIsVisible(courseId, destCursoIds, visRules, profile) {
  if (destCursoIds.has(courseId)) return true;
  const rules = (visRules || []).filter(r => r.curso_id === courseId);
  return visMatchesProfile(rules, profile);
}

/**
 * Devuelve true si el usuario puede ver un evento según sus reglas de visibilidad.
 *
 * @param {string} eventoId
 * @param {Array} visRules - todas las reglas de visibilidad de eventos
 * @param {object|null} profile
 */
export function eventoIsVisible(eventoId, visRules, profile) {
  const rules = (visRules || []).filter(r => r.evento_id === eventoId);
  return visMatchesProfile(rules, profile);
}
