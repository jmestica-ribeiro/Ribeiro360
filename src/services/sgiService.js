import { supabase } from '../lib/supabase';

/**
 * Trae categorías, documentos y solo la versión VIGENTE de cada documento
 * (una por documento, acotado). El historial completo de versiones de un
 * documento puntual se trae bajo demanda con `fetchVersionesByDocumento`
 * cuando el usuario lo expande, en vez de traer todo el historial siempre.
 */
export async function fetchSGI() {
  const [catsRes, docsRes, versRes] = await Promise.all([
    supabase.from('sgi_categorias').select('*').order('orden'),
    supabase.from('sgi_documentos').select('*').eq('activo', true).order('codigo'),
    supabase.from('sgi_versiones').select('*').eq('vigente', true),
  ]);
  if (catsRes.error) console.error('[sgiService] fetchSGI - categorias:', catsRes.error.message);
  if (docsRes.error) console.error('[sgiService] fetchSGI - documentos:', docsRes.error.message);
  if (versRes.error) console.error('[sgiService] fetchSGI - versiones:', versRes.error.message);
  return {
    categorias: catsRes.data ?? [],
    documentos: docsRes.data ?? [],
    versiones: versRes.data ?? [],
    error: catsRes.error || docsRes.error || versRes.error || null,
  };
}

export async function fetchVersionesByDocumento(documentoId) {
  const { data, error } = await supabase
    .from('sgi_versiones')
    .select('*')
    .eq('documento_id', documentoId)
    .order('numero_version', { ascending: true });
  if (error) console.error('[sgiService] fetchVersionesByDocumento:', error.message);
  return { data: data ?? [], error };
}

export async function fetchVersionVigente(documentoId) {
  const { data, error } = await supabase
    .from('sgi_versiones')
    .select('*')
    .eq('documento_id', documentoId)
    .eq('vigente', true)
    .maybeSingle();
  if (error) console.error('[sgiService] fetchVersionVigente:', error.message);
  return { data, error };
}

// ── Categorías ────────────────────────────────────────────────────────────────

export async function saveSgiCategoria(payload) {
  const { id, ...fields } = payload;
  const normalized = {
    nombre: fields.nombre,
    icono: fields.icono || 'Folder',
    color: fields.color || '#6366f1',
    descripcion: fields.descripcion || null,
    orden: parseInt(fields.orden) || 0,
    activo: fields.activo ?? true,
    parent_id: fields.parent_id || null,
    nivel_piramide: fields.nivel_piramide != null && fields.nivel_piramide !== '' ? parseInt(fields.nivel_piramide) : null,
  };
  const query = id
    ? supabase.from('sgi_categorias').update(normalized).eq('id', id).select()
    : supabase.from('sgi_categorias').insert(normalized).select();
  const { data, error } = await query;
  if (error) console.error('[sgiService] saveSgiCategoria:', error.message);
  return { data, error };
}

/**
 * Mueve/reordena carpetas (drag & drop del admin).
 * @param {{ id, parent_id, orden }[]} cambios - solo las carpetas que cambiaron
 */
export async function moveSgiCategorias(cambios) {
  const results = await Promise.all(cambios.map(({ id, parent_id, orden }) =>
    supabase.from('sgi_categorias').update({ parent_id: parent_id || null, orden }).eq('id', id)
  ));
  const error = results.find(r => r.error)?.error ?? null;
  if (error) console.error('[sgiService] moveSgiCategorias:', error.message);
  return { data: null, error };
}

/** Mueve un documento a otra carpeta (drag & drop del admin). */
export async function moveSgiDocumento(documentoId, categoriaId) {
  const { error } = await supabase.from('sgi_documentos').update({ categoria_id: categoriaId }).eq('id', documentoId);
  if (error) console.error('[sgiService] moveSgiDocumento:', error.message);
  return { data: null, error };
}

export async function deleteSgiCategoria(id) {
  const { error } = await supabase.from('sgi_categorias').delete().eq('id', id);
  if (error) console.error('[sgiService] deleteSgiCategoria:', error.message);
  return { error };
}

// ── Documentos ────────────────────────────────────────────────────────────────

/**
 * Guarda un documento y crea/actualiza su versión vigente en una sola operación.
 * @param {object} docPayload - datos del documento (puede incluir `id`)
 * @param {{ _ver_id, numero_version, fecha_emision, notas_cambios }} versionData
 */
export async function saveSgiDocumento(docPayload, versionData) {
  const { id: docId, ...docFields } = docPayload;
  let savedDocId = docId;

  if (docId) {
    const { error } = await supabase.from('sgi_documentos').update(docFields).eq('id', docId);
    if (error) {
      console.error('[sgiService] saveSgiDocumento (update):', error.message);
      return { error };
    }
  } else {
    const { data, error } = await supabase.from('sgi_documentos').insert(docFields).select();
    if (error) {
      console.error('[sgiService] saveSgiDocumento (insert):', error.message);
      return { error };
    }
    savedDocId = data?.[0]?.id;
  }

  // publicadoVersionId:  versión que quedó vigente en este guardado (aviso a todos)
  // enRevisionVersionId: versión que entró al circuito de aprobación (aviso a revisores)
  let publicadoVersionId = null;
  let enRevisionVersionId = null;
  if (savedDocId && versionData?.numero_version) {
    const isControlado = docFields.documento_controlado ?? false;
    if (versionData._ver_id) {
      // Si la versión editada había sido rechazada, al guardarla corregida vuelve a revisión.
      const { data: actual } = await supabase.from('sgi_versiones').select('estado_aprobacion').eq('id', versionData._ver_id).maybeSingle();
      const reenviar = isControlado && actual?.estado_aprobacion === 'rechazado';
      const { error: updError } = await supabase.from('sgi_versiones').update({
        numero_version: versionData.numero_version,
        fecha_emision: versionData.fecha_emision || null,
        notas_cambios: versionData.notas_cambios || null,
        ...(versionData.archivo_url && { archivo_url: versionData.archivo_url }),
        ...(reenviar && {
          estado_aprobacion: 'en_revision',
          revisor_id: null, revisor: null, fecha_revision: null, comentario_revision: null,
        }),
      }).eq('id', versionData._ver_id);
      if (updError) console.error('[sgiService] saveSgiDocumento (update version):', updError.message);
      else if (reenviar) enRevisionVersionId = versionData._ver_id;
    } else {
      // Insertamos siempre con vigente:false y luego, si corresponde, usamos el RPC
      // sgi_set_version_vigente para marcarla vigente y desmarcar el resto en una
      // sola transacción atómica (evita que dos guardados concurrentes del mismo
      // documento dejen 0 o 2 versiones vigentes).
      const { data: nuevaVersion, error: verError } = await supabase
        .from('sgi_versiones')
        .insert({
          documento_id: savedDocId,
          numero_version: versionData.numero_version,
          fecha_emision: versionData.fecha_emision || null,
          notas_cambios: versionData.notas_cambios || null,
          vigente: false,
          estado_aprobacion: isControlado ? 'en_revision' : 'aprobado',
          ...(versionData.archivo_url && { archivo_url: versionData.archivo_url }),
        })
        .select('id')
        .single();
      if (verError) console.error('[sgiService] saveSgiDocumento (insert version):', verError.message);
      if (!isControlado && nuevaVersion?.id) {
        const { error: rpcError } = await supabase.rpc('sgi_set_version_vigente', {
          p_documento_id: savedDocId,
          p_version_id: nuevaVersion.id,
        });
        if (rpcError) console.error('[sgiService] saveSgiDocumento (set vigente):', rpcError.message);
        else publicadoVersionId = nuevaVersion.id;
      }
      if (isControlado && nuevaVersion?.id) enRevisionVersionId = nuevaVersion.id;
    }
  }

  return { data: { documentoId: savedDocId, publicadoVersionId, enRevisionVersionId }, error: null };
}

export async function softDeleteSgiDocumento(id) {
  const { error } = await supabase.from('sgi_documentos').update({ activo: false }).eq('id', id);
  if (error) console.error('[sgiService] softDeleteSgiDocumento:', error.message);
  return { error };
}

// ── Lectura obligatoria ───────────────────────────────────────────────────────
// La lectura se registra por versión: una nueva revisión vigente pide confirmar de nuevo.

const esVersionPublicada = (v) => v?.vigente && (!v.estado_aprobacion || v.estado_aprobacion === 'aprobado');

/** Documentos de lectura obligatoria cuya versión vigente el usuario todavía no confirmó. */
export async function fetchLecturasPendientesSgi(userId) {
  if (!userId) return { data: [], error: null };
  const { data: versiones, error } = await supabase
    .from('sgi_versiones')
    .select('id, numero_version, fecha_emision, vigente, estado_aprobacion, documento:sgi_documentos!inner(id, titulo, codigo, activo, lectura_obligatoria, categoria:sgi_categorias(nombre, color, icono))')
    .eq('vigente', true)
    .eq('documento.lectura_obligatoria', true)
    .eq('documento.activo', true);
  if (error) {
    console.error('[sgiService] fetchLecturasPendientesSgi:', error.message);
    return { data: [], error };
  }
  const publicadas = (versiones ?? []).filter(esVersionPublicada);
  if (!publicadas.length) return { data: [], error: null };
  const { data: leidas, error: lErr } = await supabase
    .from('sgi_lecturas')
    .select('version_id')
    .eq('user_id', userId)
    .in('version_id', publicadas.map(v => v.id));
  if (lErr) console.error('[sgiService] fetchLecturasPendientesSgi (lecturas):', lErr.message);
  const leidasSet = new Set((leidas ?? []).map(l => l.version_id));
  return { data: publicadas.filter(v => !leidasSet.has(v.id)), error: lErr };
}

/** Lectura del usuario para una versión (null si no la confirmó). */
export async function fetchMiLecturaSgi(versionId, userId) {
  if (!versionId || !userId) return { data: null, error: null };
  const { data, error } = await supabase
    .from('sgi_lecturas')
    .select('leido_at')
    .eq('version_id', versionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) console.error('[sgiService] fetchMiLecturaSgi:', error.message);
  return { data, error };
}

/** El usuario confirma que leyó la versión. Idempotente. */
export async function registrarLecturaSgi({ versionId, documentoId, userId }) {
  const { error } = await supabase
    .from('sgi_lecturas')
    .upsert({ version_id: versionId, documento_id: documentoId, user_id: userId }, { onConflict: 'version_id,user_id', ignoreDuplicates: true });
  if (error) {
    console.error('[sgiService] registrarLecturaSgi:', error.message);
    return { data: null, error };
  }
  return fetchMiLecturaSgi(versionId, userId);
}

/**
 * Avance de lectura de una versión: todos los usuarios activos con su fecha de lectura (o null).
 * Requiere ser admin o tener permiso de carga SGI (RLS de sgi_lecturas).
 */
export async function fetchAvanceLecturaSgi(versionId) {
  const [usersRes, lectRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, department, job_title, office_location, avatar_url')
      .or('is_active.eq.true,is_active.is.null')
      .not('full_name', 'is', null)
      .order('full_name'),
    supabase.from('sgi_lecturas').select('user_id, leido_at').eq('version_id', versionId),
  ]);
  const error = usersRes.error || lectRes.error || null;
  if (error) {
    console.error('[sgiService] fetchAvanceLecturaSgi:', error.message);
    return { data: null, error };
  }
  const leidoPor = new Map((lectRes.data ?? []).map(l => [l.user_id, l.leido_at]));
  const usuarios = (usersRes.data ?? []).map(u => ({ ...u, leido_at: leidoPor.get(u.id) ?? null }));
  return { data: { usuarios, leidos: usuarios.filter(u => u.leido_at).length, total: usuarios.length }, error: null };
}

// ── Versiones ─────────────────────────────────────────────────────────────────

/**
 * Sube un archivo al bucket 'sgi-documentos' y retorna la ruta.
 */
export async function uploadSgiArchivo(documentoId, version, file) {
  const ext = file.name.split('.').pop();
  const fileName = `${documentoId}/rev${version}_${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from('sgi-documentos')
    .upload(fileName, file, { upsert: true });
  if (error) console.error('[sgiService] uploadSgiArchivo:', error.message);
  return { path: error ? null : fileName, error };
}

export async function saveSgiVersion(payload) {
  const { id, ...fields } = payload;
  const query = id
    ? supabase.from('sgi_versiones').update(fields).eq('id', id).select()
    : supabase.from('sgi_versiones').insert(fields).select();
  const { data, error } = await query;
  if (error) { console.error('[sgiService] saveSgiVersion:', error.message); return { data, error }; }
  // RPC atómica: marca esta versión vigente y desmarca el resto del documento
  // en una sola transacción, evitando la condición de carrera de dos updates separados.
  const targetId = id ?? data?.[0]?.id;
  if (fields.vigente && targetId) {
    const { error: rpcError } = await supabase.rpc('sgi_set_version_vigente', {
      p_documento_id: fields.documento_id,
      p_version_id: targetId,
    });
    if (rpcError) console.error('[sgiService] saveSgiVersion (set vigente):', rpcError.message);
  }
  return { data, error };
}

export async function deleteSgiVersion(id) {
  const { error } = await supabase.from('sgi_versiones').delete().eq('id', id);
  if (error) console.error('[sgiService] deleteSgiVersion:', error.message);
  return { error };
}

// ── Consultas de lectura para SGI.jsx ─────────────────────────────────────────

export async function fetchSgiCategoriasActivas() {
  const { data, error } = await supabase
    .from('sgi_categorias')
    .select('*')
    .eq('activo', true)
    .order('orden');
  if (error) console.error('[sgiService] fetchSgiCategoriasActivas:', error.message);
  return { data: data ?? [], error };
}

export async function fetchSgiDocsCounts() {
  const { data, error } = await supabase
    .from('sgi_documentos')
    .select('id, categoria_id')
    .eq('activo', true);
  if (error) console.error('[sgiService] fetchSgiDocsCounts:', error.message);
  return { data: data ?? [], error };
}

export async function fetchSgiDocumentosByCategoria(categoriaId) {
  const { data, error } = await supabase
    .from('sgi_documentos')
    .select('*, categoria:sgi_categorias(nombre, color, icono), versiones:sgi_versiones(*)')
    .eq('categoria_id', categoriaId)
    .eq('activo', true)
    .order('codigo', { ascending: true });
  if (error) console.error('[sgiService] fetchSgiDocumentosByCategoria:', error.message);
  return { data: data ?? [], error };
}

export async function searchSgiDocumentos(query, { isAdmin = false } = {}) {
  const term = query.trim().toLowerCase();
  const selectFields = 'id, titulo, codigo, etiquetas, categoria:sgi_categorias(nombre, color, icono), versiones:sgi_versiones(vigente, estado_aprobacion)';

  const [{ data: byText }, { data: byTag }] = await Promise.all([
    supabase.from('sgi_documentos').select(selectFields).eq('activo', true)
      .or(`titulo.ilike.%${term}%,codigo.ilike.%${term}%`).limit(8),
    supabase.from('sgi_documentos').select(selectFields).eq('activo', true)
      .contains('etiquetas', [term]).limit(8),
  ]);

  const merged = [...(byText ?? [])];
  for (const doc of byTag ?? []) {
    if (!merged.find(d => d.id === doc.id)) merged.push(doc);
  }

  const visible = isAdmin
    ? merged
    : merged.filter(d => d.versiones?.some(v => v.vigente && v.estado_aprobacion === 'aprobado'));

  return { data: visible.slice(0, 8), error: null };
}

// ── Consultas de lectura para SGIDocument.jsx ─────────────────────────────────

export async function fetchGerentes() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, department, job_title')
    .ilike('job_title', 'gerente%')
    .or('is_active.eq.true,is_active.is.null')
    .not('full_name', 'is', null)
    .order('full_name');
  if (error) console.error('[sgiService] fetchGerentes:', error.message);
  return { data: data ?? [], error };
}

export async function fetchSgiDocumentoById(docId) {
  const { data, error } = await supabase
    .from('sgi_documentos')
    .select('*, categoria:sgi_categorias(nombre, color, icono), aprobador_perfil:profiles!aprobador_id(id, full_name, department)')
    .eq('id', docId)
    .single();
  if (error) {
    console.error('[sgiService] fetchSgiDocumentoById:', error.message);
    return { data, error };
  }
  if (data?.created_by) {
    const { data: creador } = await supabase
      .from('profiles')
      .select('full_name, department, job_title')
      .eq('id', data.created_by)
      .maybeSingle();
    data.creador = creador ?? null;
  }
  return { data, error };
}

export async function fetchSgiVersionesByDocumento(documentoId) {
  const { data, error } = await supabase
    .from('sgi_versiones')
    .select('*')
    .eq('documento_id', documentoId)
    .order('numero_version', { ascending: true });
  if (error) console.error('[sgiService] fetchSgiVersionesByDocumento:', error.message);
  return { data: data ?? [], error };
}

export async function fetchSgiVersionesPendientes() {
  const { data, error } = await supabase
    .from('sgi_versiones')
    .select('id, estado_aprobacion, numero_version, documento:sgi_documentos!documento_id(id, titulo, codigo, activo, created_by, aprobador_id, categoria:sgi_categorias(nombre, color, icono))')
    .in('estado_aprobacion', ['en_revision', 'pendiente_aprobacion']);
  if (error) console.error('[sgiService] fetchSgiVersionesPendientes:', error.message);
  const active = (data ?? []).filter(v => v.documento?.activo !== false);
  if (active.length === 0) return { data: active, error };
  const createdByIds = [...new Set(active.map(v => v.documento?.created_by).filter(Boolean))];
  const { data: perfiles } = await supabase
    .from('profiles')
    .select('id, department')
    .in('id', createdByIds);
  const perfilesMap = Object.fromEntries((perfiles ?? []).map(p => [p.id, p]));
  const enriched = active.map(v => ({
    ...v,
    documento: v.documento
      ? { ...v.documento, creador: perfilesMap[v.documento.created_by] ?? null }
      : v.documento,
  }));
  return { data: enriched, error };
}

// ── Circuito de Aprobación ─────────────────────────────────────────────────────

export async function updateSgiDocumentoAprobador(documentoId, aprobadorId) {
  const { error } = await supabase
    .from('sgi_documentos')
    .update({ aprobador_id: aprobadorId })
    .eq('id', documentoId);
  if (error) console.error('[sgiService] updateSgiDocumentoAprobador:', error.message);
  return { error };
}

export async function reviewSgiVersion(versionId, reviewerProfile, comentario = null) {
  const { data, error } = await supabase
    .from('sgi_versiones')
    .update({
      estado_aprobacion: 'pendiente_aprobacion',
      revisor_id: reviewerProfile.id,
      revisor: reviewerProfile.full_name,
      fecha_revision: new Date().toISOString(),
      comentario_revision: comentario || null,
    })
    .eq('id', versionId)
    .select();
  if (error) { console.error('[sgiService] reviewSgiVersion:', error.message); return { data, error }; }
  // Sin permiso de UPDATE (RLS) Supabase no devuelve error: actualiza 0 filas.
  if (!data?.length) return { data, error: new Error('No tenés permiso para revisar este documento') };
  return { data, error: null };
}

/**
 * Gerencia aprueba la versión: la base (RPC sgi_aprobar_version) valida que sea el gerente
 * asignado o el del área del autor, y la marca vigente de forma atómica.
 * Un UPDATE directo lo bloqueaba RLS en silencio para gerentes que no son admin.
 */
export async function approveSgiVersion(versionId, _documentoId, _approverProfile, comentario = null) {
  const { data, error } = await supabase.rpc('sgi_aprobar_version', {
    p_version_id: versionId,
    p_comentario: comentario || null,
  });
  if (error) console.error('[sgiService] approveSgiVersion:', error.message);
  return { data, error };
}

export async function rejectSgiVersion(versionId, comentario = null) {
  const { data, error } = await supabase.rpc('sgi_rechazar_version', {
    p_version_id: versionId,
    p_comentario: comentario || null,
  });
  if (error) console.error('[sgiService] rejectSgiVersion:', error.message);
  return { data, error };
}

/** true si archivo_url es un link externo (http/https) en lugar de un path de Storage. */
export const isSgiLinkExterno = (path) => /^https?:\/\//i.test(String(path || '').trim());

export async function getSgiSignedUrl(path, seconds = 60) {
  // Los links externos se guardan tal cual en archivo_url: no requieren firma.
  if (isSgiLinkExterno(path)) return { data: { signedUrl: String(path).trim() }, error: null };
  const { data, error } = await supabase.storage
    .from('sgi-documentos')
    .createSignedUrl(path, seconds);
  if (error) console.error('[sgiService] getSgiSignedUrl:', error.message);
  return { data, error };
}

/** Descarga el archivo (bucket privado) como Blob para la vista previa in-app. */
export async function fetchSgiArchivoBlob(path) {
  if (!path || isSgiLinkExterno(path)) return { data: null, error: new Error('No es un archivo del repositorio') };
  const { data, error } = await supabase.storage.from('sgi-documentos').download(path);
  if (error) console.error('[sgiService] fetchSgiArchivoBlob:', error.message);
  return { data, error };
}

// ── Consultas para SGIEstadisticas.jsx ────────────────────────────────────────

export async function fetchSgiEstadisticasData() {
  const [
    { data: documentos, error: e1 },
    { data: hallazgos, error: e2 },
    { data: acciones, error: e3 },
    { data: categorias, error: e4 },
    { data: accionesInc, error: e5 },
    { data: incidentes, error: e6 },
  ] = await Promise.all([
    supabase.from('sgi_documentos').select('id, tipo_documento, categoria_id, created_at, activo').eq('activo', true),
    supabase.from('nc_hallazgos').select('id, tipo, estado, gerencia, paso_actual, fecha, created_at'),
    supabase.from('nc_acciones').select('id, estado, hallazgo_id, fecha_vencimiento, avance, descripcion, responsable_id, responsable:profiles!responsable_id(full_name), hallazgo:nc_hallazgos!hallazgo_id(numero, gerencia, tipo)'),
    supabase.from('sgi_categorias').select('id, nombre, color, parent_id').eq('activo', true),
    supabase.from('inc_acciones').select('id, estado, incidente_id, fecha_vencimiento, avance, descripcion, responsable_id, tipo, verif_eficaz, codigo, responsable:profiles!responsable_id(full_name), incidente:inc_incidentes!incidente_id(numero, gerencia, tipo_incidente)'),
    supabase.from('inc_incidentes').select('id, numero, estado, gerencia, sitio, tipo_incidente, clasificacion, paso_actual, fecha, created_at, tipo_lesion, parte_cuerpo, atencion_medica, lesionado_id'),
  ]);
  const error = e1 || e2 || e3 || e4;
  if (error) console.error('[sgiService] fetchSgiEstadisticasData:', error.message);
  return { documentos: documentos ?? [], hallazgos: hallazgos ?? [], acciones: acciones ?? [], categorias: categorias ?? [], accionesInc: accionesInc ?? [], incidentes: incidentes ?? [], error };
}

// ── Consultas para NoConformidades.jsx ───────────────────────────────────────

export async function fetchNcHallazgosAbiertos() {
  const { data, error } = await supabase
    .from('nc_hallazgos')
    .select('id, paso_actual, estado, tipo')
    .eq('estado', 'abierto');
  if (error) console.error('[sgiService] fetchNcHallazgosAbiertos:', error.message);
  return { data: data ?? [], error };
}

export async function fetchNcGerencias() {
  const { data, error } = await supabase
    .from('nc_hallazgos')
    .select('gerencia')
    .not('gerencia', 'is', null);
  if (error) console.error('[sgiService] fetchNcGerencias:', error.message);
  const unique = [...new Set((data ?? []).map(r => r.gerencia).filter(Boolean))].sort();
  return { data: unique, error };
}

export async function fetchNcHallazgos({ tipo, estado, fechaDesde, fechaHasta, paso, gerencia } = {}) {
  let query = supabase
    .from('nc_hallazgos')
    .select('id, tipo, numero, fecha, descripcion, paso_actual, estado, emisor:profiles!emisor_id(full_name), gerencia')
    .order('created_at', { ascending: false });

  if (tipo) query = query.eq('tipo', tipo);
  if (estado && estado !== 'todos') query = query.eq('estado', estado);
  if (fechaDesde) query = query.gte('fecha', fechaDesde);
  if (fechaHasta) query = query.lte('fecha', fechaHasta);
  if (paso !== null && paso !== undefined) query = query.eq('paso_actual', paso);
  if (gerencia) query = query.eq('gerencia', gerencia);

  const { data, error } = await query;
  if (error) console.error('[sgiService] fetchNcHallazgos:', error.message);
  return { data: data ?? [], error };
}

// ── Consultas para NCInformePDF.jsx ───────────────────────────────────────────

export async function fetchNcInformeData(hallazgoId) {
  const { data: hallazgo, error: errH } = await supabase
    .from('nc_hallazgos')
    .select('*')
    .eq('id', hallazgoId)
    .single();
  if (errH) {
    console.error('[sgiService] fetchNcInformeData - hallazgo:', errH.message);
    return { data: null, error: errH };
  }

  const [
    { data: profiles },
    { data: clientes },
    { data: accionesRaw, error: errA },
  ] = await Promise.all([
    supabase.from('profiles').select('id, full_name'),
    supabase.from('centros_de_costos').select('id, nombre'),
    supabase
      .from('nc_acciones')
      .select('id, codigo, descripcion, responsable_id, fecha_vencimiento, avance, estado, verif_eficaz, verif_fecha, verif_detalle, responsable:profiles!responsable_id(full_name)')
      .eq('hallazgo_id', hallazgoId)
      .order('fecha_vencimiento', { ascending: true, nullsFirst: false }),
  ]);

  if (errA) console.error('[sgiService] fetchNcInformeData - acciones:', errA.message);

  let acciones = accionesRaw || [];
  if (acciones.length > 0) {
    const { data: hitosData } = await supabase
      .from('nc_accion_hitos')
      .select('accion_id, fecha, porcentaje, descripcion')
      .in('accion_id', acciones.map(a => a.id))
      .order('fecha', { ascending: true });
    const hitosByAccion = {};
    (hitosData || []).forEach(h => { (hitosByAccion[h.accion_id] ??= []).push(h); });
    acciones = acciones.map(a => ({ ...a, hitos: hitosByAccion[a.id] || [] }));
  }

  return {
    data: { hallazgo, profiles: profiles || [], clientes: clientes || [], acciones },
    error: null,
  };
}

// ── Informe PDF de Incidente ──────────────────────────────────────────────────

export async function fetchIncidenteInformeData(incidenteId) {
  const [incRes, profilesRes, fivePRes, timelineRes, accionesRes] = await Promise.all([
    supabase.from('inc_incidentes').select('*').eq('id', incidenteId).single(),
    supabase.from('profiles').select('id, full_name, job_title, department').order('full_name'),
    supabase.from('inc_5p').select('*').eq('incidente_id', incidenteId).order('created_at'),
    supabase.from('inc_timeline').select('*').eq('incidente_id', incidenteId)
      .order('fecha').order('hora', { nullsFirst: true }),
    supabase.from('inc_acciones').select('*').eq('incidente_id', incidenteId).order('fecha_vencimiento', { ascending: true, nullsFirst: false }),
  ]);

  const error = incRes.error || profilesRes.error;
  if (error) return { data: null, error };

  const incidente  = incRes.data;
  const profiles   = profilesRes.data || [];
  const evidencias = fivePRes.data    || [];
  const timeline   = timelineRes.data || [];
  const acciones   = accionesRes.data || [];

  // Hitos por acción
  let hitos = [];
  if (acciones.length > 0) {
    const { data: hitosData } = await supabase
      .from('inc_acciones_hitos')
      .select('*')
      .in('accion_id', acciones.map(a => a.id))
      .order('fecha', { ascending: true });
    hitos = hitosData || [];
  }

  // Signed URLs para fotos del incidente
  const fotoPaths = [
    incidente.foto_1, incidente.foto_2, incidente.foto_3,
    incidente.foto_4, incidente.foto_5, incidente.foto_6,
  ].filter(Boolean);

  const adjuntosPaths = evidencias.map(e => e.adjunto_path).filter(Boolean);
  const allPaths = [...fotoPaths, ...adjuntosPaths];

  let signedUrls = {};
  if (allPaths.length > 0) {
    const { data: signed } = await supabase.storage
      .from('inc-adjuntos').createSignedUrls(allPaths, 3600);
    (signed || []).forEach(s => { signedUrls[s.path] = s.signedUrl; });
  }

  // Cliente
  let cliente = null;
  if (incidente.cliente_id) {
    const { data: c } = await supabase.from('centros_de_costos')
      .select('nombre').eq('id', incidente.cliente_id).single();
    cliente = c?.nombre || null;
  }

  return {
    data: { incidente, profiles, evidencias, timeline, signedUrls, cliente, acciones, hitos },
    error: null,
  };
}

// ── Consultas para Incidentes ─────────────────────────────────────────────────

export async function fetchIncidentesAbiertos() {
  const { data, error } = await supabase
    .from('inc_incidentes')
    .select('id, paso_actual, estado')
    .eq('estado', 'abierto');
  if (error) console.error('[sgiService] fetchIncidentesAbiertos:', error.message);
  return { data: data ?? [], error };
}

export async function fetchIncidentesGerencias() {
  const { data, error } = await supabase
    .from('inc_incidentes')
    .select('gerencia')
    .not('gerencia', 'is', null);
  if (error) console.error('[sgiService] fetchIncidentesGerencias:', error.message);
  const unique = [...new Set((data ?? []).map(r => r.gerencia).filter(Boolean))].sort();
  return { data: unique, error };
}

export async function fetchIncidentesSitios() {
  const { data, error } = await supabase
    .from('inc_incidentes')
    .select('sitio')
    .not('sitio', 'is', null);
  if (error) console.error('[sgiService] fetchIncidentesSitios:', error.message);
  const unique = [...new Set((data ?? []).map(r => r.sitio).filter(Boolean))].sort();
  return { data: unique, error };
}

/**
 * @param {'incidente'|'evento'|null} clase - Eventos (tipo 'Evento', reporte inicial) vs. incidentes con circuito de 6 pasos.
 */
export async function fetchIncidentes({ tipo, clase, estado, fechaDesde, fechaHasta, paso, gerencia, sitio, tipoIncidente, clasificacion } = {}) {
  let query = supabase
    .from('inc_incidentes')
    .select('id, tipo, numero, fecha, descripcion, paso_actual, estado, gerencia, sitio, lugar, nombre_reporta, tipo_incidente, clasificacion, emisor:profiles!emisor_id(full_name)')
    .order('fecha', { ascending: false });

  if (tipo) query = query.eq('tipo', tipo);
  // Los Eventos no recorren los pasos: filtrar por paso implica solo incidentes.
  if (clase === 'evento') query = query.eq('tipo', 'Evento');
  else if (clase === 'incidente' || paso) query = query.or('tipo.is.null,tipo.neq.Evento');
  if (estado && estado !== 'todos') query = query.eq('estado', estado);
  if (fechaDesde) query = query.gte('fecha', fechaDesde);
  if (fechaHasta) query = query.lte('fecha', fechaHasta);
  if (paso) query = query.eq('paso_actual', paso);
  if (gerencia) query = query.eq('gerencia', gerencia);
  if (sitio) query = query.eq('sitio', sitio);
  if (tipoIncidente) query = query.eq('tipo_incidente', tipoIncidente);
  if (clasificacion) query = query.eq('clasificacion', clasificacion);

  const { data, error } = await query;
  if (error) console.error('[sgiService] fetchIncidentes:', error.message);
  const mapped = (data ?? []).map(r => ({ ...r, emisor_nombre: r.emisor?.full_name ?? null }));
  return { data: mapped, error };
}

// ── Equipos de Medición ───────────────────────────────────────────────────────

const DIAS_ALERTA = 30;

export function calcularEstadoEquipo(fechaProxima) {
  if (!fechaProxima) return 'sin_fecha';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const proxima = new Date(fechaProxima);
  const diffDias = Math.floor((proxima - hoy) / (1000 * 60 * 60 * 24));
  if (diffDias < 0) return 'vencido';
  if (diffDias <= DIAS_ALERTA) return 'por_vencer';
  return 'vigente';
}

export async function fetchEquiposMedicion() {
  const { data, error } = await supabase
    .from('sgi_equipos_medicion')
    .select('*')
    .order('tipo', { ascending: true });
  if (error) console.error('[sgiService] fetchEquiposMedicion:', error.message);
  const enriched = (data ?? []).map(e => ({
    ...e,
    estado: calcularEstadoEquipo(e.fecha_proxima_verificacion),
  }));
  return { data: enriched, error };
}

export async function saveEquipoMedicion(payload) {
  const { id, ...fields } = payload;
  const query = id
    ? supabase.from('sgi_equipos_medicion').update(fields).eq('id', id).select()
    : supabase.from('sgi_equipos_medicion').insert(fields).select();
  const { data, error } = await query;
  if (error) console.error('[sgiService] saveEquipoMedicion:', error.message);
  return { data, error };
}

export async function deleteEquipoMedicion(id) {
  const { error } = await supabase.from('sgi_equipos_medicion').delete().eq('id', id);
  if (error) console.error('[sgiService] deleteEquipoMedicion:', error.message);
  return { error };
}

export async function uploadCeqAdjunto(equipoId, file) {
  const ext = file.name.split('.').pop();
  const path = `${equipoId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('ceq-adjuntos').upload(path, file, { upsert: true });
  if (error) console.error('[sgiService] uploadCeqAdjunto:', error.message);
  return { path: error ? null : path, error };
}

export async function getCeqAdjuntoSignedUrl(path, seconds = 120) {
  const { data, error } = await supabase.storage.from('ceq-adjuntos').createSignedUrl(path, seconds);
  if (error) console.error('[sgiService] getCeqAdjuntoSignedUrl:', error.message);
  return { data, error };
}

// ── Checklists de Equipo ──────────────────────────────────────────────────────

export async function fetchCheqItems(tipoEquipo) {
  const { data, error } = await supabase
    .from('cheq_items')
    .select('*')
    .eq('tipo_equipo', tipoEquipo)
    .eq('activo', true)
    .order('orden', { ascending: true });
  if (error) console.error('[sgiService] fetchCheqItems:', error.message);
  return { data: data ?? [], error };
}

export async function fetchAllCheqItems() {
  const { data, error } = await supabase
    .from('cheq_items')
    .select('*')
    .order('tipo_equipo', { ascending: true })
    .order('orden', { ascending: true });
  if (error) console.error('[sgiService] fetchAllCheqItems:', error.message);
  return { data: data ?? [], error };
}

export async function saveCheqItem(payload) {
  const { id, ...fields } = payload;
  const query = id
    ? supabase.from('cheq_items').update(fields).eq('id', id).select()
    : supabase.from('cheq_items').insert(fields).select();
  const { data, error } = await query;
  if (error) console.error('[sgiService] saveCheqItem:', error.message);
  return { data, error };
}

export async function deleteCheqItem(id) {
  const { error } = await supabase.from('cheq_items').delete().eq('id', id);
  if (error) console.error('[sgiService] deleteCheqItem:', error.message);
  return { error };
}

export async function saveCheqChecklist(header, respuestas) {
  const { data: checklist, error: errCheck } = await supabase
    .from('cheq_checklists')
    .insert(header)
    .select()
    .single();
  if (errCheck) {
    console.error('[sgiService] saveCheqChecklist (header):', errCheck.message);
    return { data: null, error: errCheck };
  }
  const rows = respuestas.map(r => ({ ...r, checklist_id: checklist.id }));
  const { error: errResp } = await supabase.from('cheq_respuestas').insert(rows);
  if (errResp) console.error('[sgiService] saveCheqChecklist (respuestas):', errResp.message);
  return { data: checklist, error: errResp };
}

export async function fetchCheqChecklists({ tipoEquipo, dominio, internoNro, page = 1, pageSize = 15 } = {}) {
  const from = (page - 1) * pageSize;
  const to   = from + pageSize - 1;

  let query = supabase
    .from('cheq_checklists')
    .select('*, operador:profiles!operador_id(full_name)', { count: 'exact' })
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (tipoEquipo) query = query.eq('tipo_equipo', tipoEquipo);
  if (dominio)    query = query.ilike('dominio', `%${dominio}%`);
  if (internoNro) query = query.ilike('interno_nro', `%${internoNro}%`);
  const { data, error, count } = await query;
  if (error) console.error('[sgiService] fetchCheqChecklists:', error.message);
  return { data: data ?? [], error, total: count ?? 0 };
}

export async function fetchCheqDetalle(id) {
  const { data, error } = await supabase
    .from('cheq_checklists')
    .select('*, operador:profiles!operador_id(full_name), respuestas:cheq_respuestas(*, item:cheq_items(nombre, orden, seccion))')
    .eq('id', id)
    .single();
  if (error) console.error('[sgiService] fetchCheqDetalle:', error.message);
  return { data, error };
}

export async function deleteCheqChecklist(id) {
  const { error } = await supabase.from('cheq_checklists').delete().eq('id', id);
  if (error) console.error('[sgiService] deleteCheqChecklist:', error.message);
  return { error };
}
