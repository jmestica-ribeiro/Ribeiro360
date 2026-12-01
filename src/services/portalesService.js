import { supabase } from '../lib/supabase';

/**
 * Configuración de acceso de todos los portales de Explorar.
 * @returns {{ data: { departamento, publico, usuarios_ids }[], error }}
 */
export async function fetchPortalesConfig() {
  const { data, error } = await supabase
    .from('portales_config')
    .select('departamento, publico, usuarios_ids');
  if (error) {
    // Compatibilidad: si la migración de usuarios_ids aún no se aplicó, seguir con lo básico.
    const fallback = await supabase.from('portales_config').select('departamento, publico');
    if (!fallback.error) return { data: (fallback.data ?? []).map(r => ({ ...r, usuarios_ids: [] })), error: null };
    console.error('[portalesService] fetchPortalesConfig:', error.message);
  }
  return { data: (data ?? []).map(r => ({ ...r, usuarios_ids: r.usuarios_ids ?? [] })), error };
}

/**
 * Guarda (upsert) el acceso a un portal.
 * @param {string} departamento - Nombre exacto del departamento
 * @param {{ publico?: boolean, usuarios_ids?: string[] }} cambios
 */
export async function savePortalAcceso(departamento, cambios) {
  const { data, error } = await supabase
    .from('portales_config')
    .upsert([{ departamento, ...cambios }], { onConflict: 'departamento' })
    .select();
  if (error) console.error('[portalesService] savePortalAcceso:', error.message);
  return { data: data?.[0] ?? null, error };
}

/** Atajo: solo público/privado. */
export function updatePortalVisibilidad(departamento, publico) {
  return savePortalAcceso(departamento, { publico });
}
