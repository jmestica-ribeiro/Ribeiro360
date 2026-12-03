import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { handleCors, getCorsHeaders } from '../_shared/cors.ts';
import { getAuthenticatedUser, getAdminClient, requireAdminRole } from '../_shared/auth.ts';
import { APP_URL, emailLayout, escapeHtml } from '../_shared/emailLayout.ts';
import {
  loadCircuitoConfig, resolveRevisores, resolveAprobadores, getPersona,
  circuitoSubject, buildCircuitoHtml,
  type EventoCircuito, type Rol, type DocEmail, type Persona,
} from '../_shared/sgiCircuito.ts';

// ── Tipos NC ──────────────────────────────────────────────────────────────────

const TIPOS_NC: Record<string, { label: string; subtitulo: (n: string) => string }> = {
  emisor:                { label: 'Emisor del Hallazgo',              subtitulo: (n) => `Se te asignó como emisor/a en ${n}` },
  auditor:               { label: 'Auditor/a',                        subtitulo: (n) => `Se te asignó como auditor/a en ${n}` },
  responsable_proceso:   { label: 'Responsable del Proceso',          subtitulo: (n) => `Se te asignó como responsable del proceso en ${n}` },
  responsable_analisis:  { label: 'Responsable de Análisis',          subtitulo: (n) => `Se te asignó como responsable del análisis en ${n}` },
  participante_analisis: { label: 'Participante del Análisis',        subtitulo: (n) => `Se te incluyó en el equipo de análisis de ${n}` },
  responsable_verif:     { label: 'Verificación de Eficacia',         subtitulo: (n) => `Se te asignó para verificar la eficacia de ${n}` },
  responsable_accion:    { label: 'Responsable de Acción Correctiva', subtitulo: (n) => `Se te asignó una acción correctiva en ${n}` },
};

// ── Builders por tipo ─────────────────────────────────────────────────────────

function buildNcHtml(fullName: string, hallazgoNumero: string, tipo: string, hallazgoId: string): string {
  const config = TIPOS_NC[tipo];
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'SGI Hallazgos',
    mensaje: config?.subtitulo(hallazgoNumero) ?? `Nueva asignación en ${hallazgoNumero}`,
    badgeLabel: 'Hallazgo',
    badgeValue: hallazgoNumero,
    badgeLabel2: 'Tu rol',
    badgeValue2: config?.label ?? 'Asignación',
    link: `${APP_URL}/sgi/nc/${hallazgoId}`,
    linkLabel: 'Ver hallazgo →',
  });
}

function buildSgiHtml(fullName: string, documentoTitulo: string, versionNumero: string, evento: string, documentoId: string): string {
  const EVENTOS: Record<string, string> = {
    pendiente_aprobacion: `El documento "${documentoTitulo}" tiene una versión pendiente de tu aprobación`,
    aprobado:             `La versión ${versionNumero} de "${documentoTitulo}" fue aprobada y está vigente`,
    rechazado:            `La versión ${versionNumero} de "${documentoTitulo}" fue rechazada`,
  };
  const EVENTO_BADGE: Record<string, string> = {
    pendiente_aprobacion: 'Pendiente de aprobación',
    aprobado:             'Aprobado ✓',
    rechazado:            'Rechazado',
  };
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'SGI · Documentos',
    mensaje: EVENTOS[evento] ?? `Actualización en "${documentoTitulo}"`,
    badgeLabel: 'Documento',
    badgeValue: documentoTitulo,
    badgeLabel2: 'Estado',
    badgeValue2: EVENTO_BADGE[evento] ?? evento,
    link: `${APP_URL}/sgi/documento/${documentoId}`,
    linkLabel: 'Ver documento →',
    footer: 'Este email fue generado automáticamente por Ribeiro 360.<br />Si creés que fue un error, contactá al área de SGI.',
  });
}


type SgiPublicado = { documentoId: string; titulo: string; codigo?: string | null; versionNumero?: string | null; esNuevo: boolean; mensajeExtra?: string | null; obligatoria?: boolean; carpeta?: string | null };

// Ruta completa de la carpeta SGI (ej. "Procedimientos › Calidad").
async function rutaCarpetaSgi(admin: ReturnType<typeof getAdminClient>, categoriaId: string | null): Promise<string | null> {
  if (!categoriaId) return null;
  const { data: cats } = await admin.from('sgi_categorias').select('id, nombre, parent_id');
  const porId = new Map((cats ?? []).map((c: { id: string; nombre: string; parent_id: string | null }) => [c.id, c]));
  const partes: string[] = [];
  let actual = porId.get(categoriaId);
  while (actual && partes.length < 10) {
    partes.unshift(actual.nombre);
    actual = actual.parent_id ? porId.get(actual.parent_id) : undefined;
  }
  return partes.length ? partes.join(' › ') : null;
}

function sgiPublicadoSubject(d: SgiPublicado): string {
  if (d.obligatoria) return `Lectura obligatoria: ${d.titulo} · Ribeiro 360`;
  return d.esNuevo
    ? `Nuevo documento SGI: ${d.titulo} · Ribeiro 360`
    : `Documento SGI actualizado: ${d.titulo} · Ribeiro 360`;
}

function buildSgiPublicadoHtml(fullName: string, d: SgiPublicado): string {
  const titulo = escapeHtml(d.titulo);
  const extra = d.mensajeExtra?.trim()
    ? `<p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.6;white-space:pre-line;">${escapeHtml(d.mensajeExtra.trim())}</p>`
    : '';
  const avisoObligatoria = d.obligatoria
    ? `<div style="margin:0 0 20px;padding:14px 16px;border-radius:10px;background:#FEF3C7;border:1px solid #F59E0B;">
        <p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#92400E;">⚠ Lectura obligatoria</p>
        <p style="margin:0;font-size:14px;color:#78350F;line-height:1.5;">Ingresá al documento, leelo completo y presioná <strong>“Confirmar lectura”</strong>. Tu confirmación queda registrada.</p>
      </div>`
    : '';
  const revision = d.versionNumero ? `Rev. ${escapeHtml(d.versionNumero)}` : '—';
  return emailLayout({
    primerNombre: escapeHtml(fullName?.split(' ')[0] || 'Hola'),
    subtitulo: d.obligatoria ? 'SGI · Lectura obligatoria' : 'SGI · Documentos',
    mensaje: d.obligatoria
      ? `Tenés un documento de lectura obligatoria: "${titulo}"`
      : d.esNuevo
        ? `Se publicó un nuevo documento: "${titulo}"`
        : `Hay una nueva revisión vigente de "${titulo}"`,
    extraHtml: avisoObligatoria + extra,
    badgeLabel: 'Documento',
    badgeValue: d.codigo ? `${escapeHtml(d.codigo)} · ${titulo}` : titulo,
    badgeLabel2: d.obligatoria ? 'Acción requerida' : 'Revisión',
    badgeValue2: d.obligatoria ? `Confirmar lectura · ${revision}` : revision,
    detalles: [{ label: 'Ubicación', value: d.carpeta ? escapeHtml(d.carpeta) : '' }],
    link: `${APP_URL}/sgi/documento/${encodeURIComponent(d.documentoId)}`,
    linkLabel: d.obligatoria ? 'Leer y confirmar →' : 'Ver documento →',
    footer: 'Este email fue generado automáticamente por Ribeiro 360 al publicarse un documento del SGI.',
  });
}

function buildIncHtml(fullName: string, incidenteNumero: string, accionDescripcion: string, incidenteId: string): string {
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'SGI · Incidentes',
    mensaje: `Se te asignó una acción correctiva en ${incidenteNumero}`,
    badgeLabel: 'Incidente',
    badgeValue: incidenteNumero,
    badgeLabel2: 'Acción',
    badgeValue2: accionDescripcion.length > 60 ? accionDescripcion.slice(0, 57) + '…' : accionDescripcion,
    link: `${APP_URL}/sgi/incidentes/${incidenteId}`,
    linkLabel: 'Ver incidente →',
    footer: 'Este email fue generado automáticamente por Ribeiro 360.<br />Si creés que fue un error, contactá al área de Seguridad.',
  });
}

// ── Difusión de Eventos (incidentes tipo 'Evento') ───────────────────────────

type EventoDifusion = {
  id: string; numero: string; fecha?: string | null; hora?: string | null; lugar?: string | null;
  gerencia?: string | null; afectado?: string | null; reporta?: string | null;
  descripcion?: string | null; acciones?: string | null; adjuntos?: number; mensajeExtra?: string | null;
  fotos?: string[];      // src de cada foto: 'cid:…' en el envío real, URL firmada en la vista previa
  noIncluidos?: number;  // adjuntos que no entraron en el mail (por tamaño)
};

type Adjunto = { filename: string; content: string; content_id?: string };

const EXT_IMAGEN = /\.(jpe?g|png|gif|webp)$/i;

// Placeholder 16:10 para la vista previa del panel cuando todavía no hay fotos reales.
const FOTO_PLACEHOLDER = 'data:image/svg+xml;base64,' + btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750">'
  + '<rect width="1200" height="750" fill="#e5e7eb"/>'
  + '<g fill="none" stroke="#9ca3af" stroke-width="14" stroke-linejoin="round">'
  + '<rect x="480" y="270" width="240" height="170" rx="22"/><circle cx="600" cy="355" r="48"/><path d="M545 270l20-32h70l20 32"/></g>'
  + '<text x="600" y="510" text-anchor="middle" font-family="Arial,sans-serif" font-size="40" fill="#6b7280">Foto del evento</text></svg>',
);
const MAX_ADJUNTOS_BYTES = 20 * 1024 * 1024; // Resend admite ~40 MB por mail ya codificado en base64

function aBase64(buf: Uint8Array): string {
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Descarga los adjuntos del evento: fotos embebidas en el cuerpo (cid) + el resto como archivos adjuntos. */
async function adjuntosEvento(admin: ReturnType<typeof getAdminClient>, incidenteId: string) {
  const { data: lista } = await admin.storage.from('inc-adjuntos').list(incidenteId, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  const archivos = (lista ?? []).filter(f => f.name && !f.name.startsWith('.'));
  const attachments: Adjunto[] = [];
  const fotos: string[] = [];
  let bytes = 0, noIncluidos = 0, nFoto = 0, nArch = 0;
  for (const f of archivos) {
    const { data: blob, error } = await admin.storage.from('inc-adjuntos').download(`${incidenteId}/${f.name}`);
    if (error || !blob || bytes + blob.size > MAX_ADJUNTOS_BYTES) { noIncluidos++; continue; }
    bytes += blob.size;
    const content = aBase64(new Uint8Array(await blob.arrayBuffer()));
    const ext = (f.name.split('.').pop() || 'bin').toLowerCase();
    if (EXT_IMAGEN.test(f.name)) {
      const cid = `foto-${++nFoto}`;
      attachments.push({ filename: `foto-${nFoto}.${ext}`, content, content_id: cid });
      fotos.push(`cid:${cid}`);
    } else {
      attachments.push({ filename: `adjunto-${++nArch}.${ext}`, content });
    }
  }
  return { attachments, fotos, total: archivos.length, noIncluidos };
}

/** URLs firmadas de las fotos: solo para la vista previa del panel, que no resuelve cid:. */
async function fotosPreview(admin: ReturnType<typeof getAdminClient>, incidenteId: string): Promise<string[]> {
  const { data: lista } = await admin.storage.from('inc-adjuntos').list(incidenteId, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  const paths = (lista ?? []).filter(f => f.name && EXT_IMAGEN.test(f.name)).map(f => `${incidenteId}/${f.name}`);
  if (!paths.length) return [];
  const { data } = await admin.storage.from('inc-adjuntos').createSignedUrls(paths, 3600);
  return (data ?? []).map(d => d.signedUrl).filter((u): u is string => !!u);
}

/** Un mail con la lista de destinatarios (como el aviso original de CMASS), en grupos de 50. */
async function sendConAdjuntos(resendKey: string, destinatarios: string[], subject: string, html: string, attachments: Adjunto[]) {
  let sent = 0, failed = 0;
  for (let i = 0; i < destinatarios.length; i += 50) {
    const to = destinatarios.slice(i, i + 50);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Ribeiro 360 <notificaciones@notificaciones.ribeiro.ar>', to, subject, html, attachments }),
    });
    if (res.ok) sent += to.length;
    else { failed += to.length; console.error('[send-nc-email] inc_evento error', res.status, await res.text()); }
    if (i + 50 < destinatarios.length) await new Promise(r => setTimeout(r, 600));
  }
  return { sent, failed };
}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

function fechaCorta(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function eventoSubject(d: EventoDifusion): string {
  return `Reporte Inicial de Incidentes · ${d.numero}${d.lugar ? ` · ${d.lugar}` : ''}`;
}

// "Reporte Inicial de Incidentes" de CMASS, con el mismo layout que el resto de los mails de Ribeiro 360.
function buildEventoDifusionHtml(d: EventoDifusion): string {
  const p = 'margin:0 0 16px;font-size:15px;color:#374151;line-height:1.6;';
  const texto = (v?: string | null) => (v?.trim() ? escapeHtml(v.trim()).replace(/\n/g, '<br />') : '');
  const intro = `<p style="${p}">Mediante el presente comunicamos que se ha generado un nuevo Reporte Inicial de Incidentes.</p>`;
  const extra = d.mensajeExtra?.trim()
    ? `<p style="${p}white-space:pre-line;">${escapeHtml(d.mensajeExtra.trim())}</p>`
    : '';
  const fotos = (d.fotos ?? []).length
    ? `<p style="margin:0 0 10px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;color:#6b7280;">Fotos</p>` +
      (d.fotos ?? []).map(src => `<img src="${escapeHtml(src)}" alt="Foto del evento" width="496" style="display:block;width:100%;max-width:496px;height:auto;border-radius:8px;border:1px solid #e5e7eb;margin:0 0 12px;" />`).join('')
    : '';
  const otros = (d.adjuntos ?? 0) - (d.fotos ?? []).length - (d.noIncluidos ?? 0);
  const notaAdjuntos = [
    otros > 0 ? `Se ${otros === 1 ? 'adjunta 1 archivo' : `adjuntan ${otros} archivos`} al correo.` : '',
    d.noIncluidos ? `${d.noIncluidos === 1 ? 'Un archivo no se incluyó' : `${d.noIncluidos} archivos no se incluyeron`} por su tamaño: ${d.noIncluidos === 1 ? 'está disponible' : 'están disponibles'} en Ribeiro 360.` : '',
  ].filter(Boolean).join(' ');
  const post = (fotos || notaAdjuntos)
    ? `<div style="margin:-8px 0 28px;">${fotos}${notaAdjuntos ? `<p style="margin:4px 0 0;font-size:13px;color:#6b7280;">${notaAdjuntos}</p>` : ''}</div>`
    : '';
  const cuando = [fechaCorta(d.fecha), d.hora ? `${escapeHtml(d.hora)} hs` : ''].filter(Boolean).join(' · ') || '—';
  return emailLayout({
    primerNombre: 'equipo',
    subtitulo: 'SGI · Reporte Inicial de Incidentes',
    mensaje: `Nuevo evento registrado: ${escapeHtml(d.numero)}`,
    extraHtml: intro + extra,
    badgeLabel: 'Tipo de incidente',
    badgeValue: `Evento · ${escapeHtml(d.numero)}`,
    badgeLabel2: 'Fecha y hora de ocurrencia',
    badgeValue2: cuando,
    detalles: [
      { label: 'Quién informa', value: texto(d.reporta) },
      { label: 'Zona / área de ocurrencia', value: texto(d.gerencia) },
      { label: 'Lugar de ocurrencia', value: texto(d.lugar) },
      { label: 'Descripción del incidente', value: texto(d.descripcion) },
      { label: 'Personal afectado', value: texto(d.afectado) },
      { label: 'Acciones inmediatas realizadas', value: texto(d.acciones) },
    ],
    postHtml: post,
    link: `${APP_URL}/sgi/incidentes/${encodeURIComponent(d.id)}`,
    linkLabel: 'Ver el reporte →',
    footer: 'Queda usted notificado. Se trabaja en ampliar dicha información.<br /><br />'
      + '<strong style="color:#6b7280;">Dpto. CMASS · Ribeiro SRL</strong><br />'
      + 'Ruta Prov 34 – KM 5.606 · 8201 - 25 de Mayo - La Pampa – Argentina · <a href="https://www.ribeiro.ar" style="color:#9ca3af;">www.ribeiro.ar</a>',
  });
}

/** Destinatarios de la difusión: correos libres + usuarios elegidos (sin duplicados). */
async function destinatariosDifusion(
  admin: ReturnType<typeof getAdminClient>, emails: unknown, usuariosIds: unknown,
): Promise<{ email: string; nombre: string }[]> {
  const porEmail = new Map<string, { email: string; nombre: string }>();
  const ids = Array.isArray(usuariosIds) ? usuariosIds.filter((x): x is string => typeof x === 'string') : [];
  if (ids.length) {
    const { data } = await admin.from('profiles').select('full_name, email').in('id', ids).not('email', 'is', null).or('is_active.eq.true,is_active.is.null');
    for (const p of (data ?? []) as { full_name: string | null; email: string }[]) {
      porEmail.set(p.email.toLowerCase(), { email: p.email, nombre: p.full_name?.split(' ')[0] || 'equipo' });
    }
  }
  for (const e of Array.isArray(emails) ? emails : []) {
    const email = String(e ?? '').trim();
    if (!EMAIL_RE.test(email) || porEmail.has(email.toLowerCase())) continue;
    porEmail.set(email.toLowerCase(), { email, nombre: 'equipo' });
  }
  return [...porEmail.values()];
}

function buildCursoHtml(fullName: string, cursoTitulo: string, cursoId: string): string {
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'Capacitaciones',
    mensaje: `Hay un nuevo curso disponible para vos: "${cursoTitulo}"`,
    badgeLabel: 'Curso',
    badgeValue: cursoTitulo,
    link: `${APP_URL}/cursos/${cursoId}`,
    linkLabel: 'Ver curso →',
    footer: 'Este email fue generado automáticamente por Ribeiro 360.',
  });
}

function buildPublicacionHtml(fullName: string, titulo: string, tipo: string): string {
  const esAnuncio = tipo === 'anuncio';
  const nombre = fullName?.split(' ')[0] ?? 'Hola';
  const emoji = esAnuncio ? '📢' : '📸';
  const tipoLabel = esAnuncio ? 'un nuevo anuncio' : 'una nueva foto';
  const accion = esAnuncio ? 'publicó un anuncio' : 'subió una foto';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Novedades en Ribeiro 360</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f0f2f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">

          <!-- Logo -->
          <tr>
            <td style="padding-bottom:20px;text-align:center;">
              <img src="https://i.ibb.co/k2twLzyj/logo3.png" alt="Ribeiro" height="32" style="display:inline-block;height:32px;width:auto;" />
            </td>
          </tr>

          <!-- Card principal -->
          <tr>
            <td style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">

              <!-- Banner con emoji grande -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:linear-gradient(135deg,#1a1a1a 0%,#2d2d2d 100%);padding:36px 32px 28px;text-align:center;">
                    <div style="font-size:48px;line-height:1;margin-bottom:16px;">${emoji}</div>
                    <p style="margin:0;font-size:13px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#f5c518;">Ribeiro Social</p>
                  </td>
                </tr>
              </table>

              <!-- Cuerpo -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:32px 32px 28px;">
                    <p style="margin:0 0 6px;font-size:14px;color:#9ca3af;">Hola, <strong style="color:#374151;">${nombre}</strong> 👋</p>
                    <h2 style="margin:0 0 12px;font-size:22px;font-weight:800;color:#111827;line-height:1.25;">
                      ¡Hay ${tipoLabel} en el feed!
                    </h2>
                    <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
                      Alguien ${accion} en la intranet:
                    </p>

                    <!-- Cita del título -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      <tr>
                        <td style="background:#fafafa;border-left:4px solid #f5c518;border-radius:0 8px 8px 0;padding:14px 18px;">
                          <p style="margin:0;font-size:16px;font-weight:700;color:#111827;">"${titulo}"</p>
                        </td>
                      </tr>
                    </table>

                    <!-- CTA -->
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="border-radius:10px;overflow:hidden;">
                          <a href="${APP_URL}/social"
                             style="display:inline-block;background:#f5c518;color:#1a1a1a;text-decoration:none;font-weight:800;font-size:15px;padding:14px 32px;border-radius:10px;letter-spacing:0.3px;">
                            Ver en Social &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 0 8px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                Recibís esto porque sos parte del equipo Ribeiro 🙌
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEventoHtml(fullName: string, eventoTitulo: string, eventoFecha: string, eventoId: string): string {
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'Eventos',
    mensaje: `Hay un nuevo evento: "${eventoTitulo}"`,
    badgeLabel: 'Evento',
    badgeValue: eventoTitulo,
    badgeLabel2: 'Fecha',
    badgeValue2: eventoFecha,
    link: `${APP_URL}/eventos`,
    linkLabel: 'Ver eventos →',
    footer: 'Este email fue generado automáticamente por Ribeiro 360.',
  });
}

// ── Visibilidad server-side ───────────────────────────────────────────────────

function matchesVisibilidad(rules: { campo: string; valor: string }[], profile: Record<string, string>): boolean {
  if (!rules || rules.length === 0) return false;
  return rules.every(r => {
    const v = profile[r.campo];
    return v && v.toLowerCase() === r.valor.toLowerCase();
  });
}

const PASOS_NC: Record<number, string> = {
  1: 'Paso 1 — Registro del Hallazgo',
  2: 'Paso 2 — Análisis de Causa Raíz',
  3: 'Paso 3 — Acciones Correctivas',
  4: 'Paso 4 — Verificación de Eficacia',
  5: 'Paso 5 — Cierre',
};

function buildNcEstadoHtml(fullName: string, hallazgoNumero: string, evento: string, hallazgoId: string, nuevoPaso?: number): string {
  const pasoLabel = nuevoPaso ? (PASOS_NC[nuevoPaso] ?? `Paso ${nuevoPaso}`) : '';
  const MENSAJES: Record<string, string> = {
    avance:          `El hallazgo ${hallazgoNumero} avanzó a ${pasoLabel}`,
    cerrado:         `El hallazgo ${hallazgoNumero} fue cerrado`,
    verif_aprobada:  `La verificación de eficacia de ${hallazgoNumero} fue aprobada`,
    verif_rechazada: `La verificación de ${hallazgoNumero} no fue eficaz — se creó una acción rectificativa`,
  };
  const BADGES: Record<string, string> = {
    avance:          pasoLabel || 'En proceso',
    cerrado:         'Cerrado ✓',
    verif_aprobada:  'Verificación aprobada ✓',
    verif_rechazada: 'Requiere acción rectificativa',
  };
  return emailLayout({
    primerNombre: fullName?.split(' ')[0] ?? 'Hola',
    subtitulo: 'SGI Hallazgos',
    mensaje: MENSAJES[evento] ?? `Actualización en ${hallazgoNumero}`,
    badgeLabel: 'Hallazgo',
    badgeValue: hallazgoNumero,
    badgeLabel2: 'Nuevo paso',
    badgeValue2: BADGES[evento] ?? evento,
    link: `${APP_URL}/sgi/nc/${hallazgoId}`,
    linkLabel: 'Ver hallazgo →',
  });
}

// ── Helper: enviar un email via Resend ────────────────────────────────────────

async function sendEmail(resendKey: string, to: string, subject: string, html: string): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Ribeiro 360 <notificaciones@notificaciones.ribeiro.ar>', to: [to], subject, html }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend error ${res.status}: ${body}`);
  }
}

// ── Helper: envío masivo por lotes (Resend batch, máx. 100 por request) ─────
// Evita el rate limit de Resend (~2 req/s), que hace fallar un Promise.all con cientos de emails.

async function sendBatch(resendKey: string, emails: { to: string; subject: string; html: string }[]): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  for (let i = 0; i < emails.length; i += 100) {
    const chunk = emails.slice(i, i + 100);
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk.map(e => ({ from: 'Ribeiro 360 <notificaciones@notificaciones.ribeiro.ar>', to: [e.to], subject: e.subject, html: e.html }))),
    });
    if (res.ok) sent += chunk.length;
    else { failed += chunk.length; console.error('[send-nc-email] batch error', res.status, await res.text()); }
    if (i + 100 < emails.length) await new Promise(r => setTimeout(r, 600));
  }
  return { sent, failed };
}

// ── Serve ─────────────────────────────────────────────────────────────────────

serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    const authUser = await getAuthenticatedUser(req);
    const adminClient = getAdminClient();

    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) {
      console.warn('[send-nc-email] RESEND_API_KEY no configurada — emails omitidos');
      return new Response(JSON.stringify({ ok: true, sent: 0, skipped: 'no_api_key' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const notifType: string = body.notifType ?? 'nc';
    const json = (obj: unknown, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // ── SGI circuito de aprobación ────────────────────────────────────────
    // mode 'send'    → { versionId, evento }. Destinatarios y datos se resuelven en el servidor,
    //                  según la config de Admin › SGI. El evento debe coincidir con el estado real.
    // mode 'preview' → (admin) { evento, rol, ...muestra } → asunto + HTML, sin enviar.
    // mode 'test'    → (admin) envía la muestra solo al admin que lo pide.
    if (notifType === 'sgi_circuito') {
      const mode: string = body.mode ?? 'send';
      const cfg = await loadCircuitoConfig(adminClient);

      if (mode === 'preview' || mode === 'test') {
        await requireAdminRole(adminClient, authUser.id);
        const evento = body.evento as EventoCircuito;
        const rol = (body.rol ?? 'revisor') as Rol;
        const sample: DocEmail = {
          documentoId: body.documentoId ?? 'preview',
          titulo: String(body.titulo || 'Procedimiento de ejemplo'),
          codigo: body.codigo ?? null,
          versionNumero: body.versionNumero ?? null,
          comentario: body.comentario ?? 'Falta actualizar el punto 4 según la norma vigente.',
          dias: Number(body.dias ?? cfg.recordatorio_dias) || 3,
          area: body.area ?? cfg.revisor_departamento,
        };
        const { data: me } = await adminClient.from('profiles').select('full_name, email').eq('id', authUser.id).single();
        const subject = circuitoSubject(evento, rol, sample);
        const html = buildCircuitoHtml(me?.full_name ?? 'Nombre', evento, rol, sample);
        if (mode === 'preview') return json({ ok: true, subject, html });
        const to = me?.email ?? authUser.email;
        if (!to) return json({ error: 'Tu usuario no tiene email' }, 400);
        await sendEmail(resendKey, to, `[PRUEBA] ${subject}`, html);
        return json({ ok: true, sent: 1, to });
      }

      const { versionId, evento } = body as { versionId?: string; evento?: EventoCircuito };
      const ESTADO_ESPERADO: Record<string, string> = {
        revision_pendiente: 'en_revision',
        pendiente_aprobacion: 'pendiente_aprobacion',
        aprobado: 'aprobado',
        rechazado: 'rechazado',
      };
      if (!versionId || !evento || !ESTADO_ESPERADO[evento]) return json({ error: 'Faltan parámetros SGI_CIRCUITO' }, 400);
      if (!cfg.enabled) return json({ ok: true, sent: 0, skipped: 'deshabilitado' });

      const { data: ver, error: vErr } = await adminClient
        .from('sgi_versiones')
        .select('id, numero_version, estado_aprobacion, revisor_id, comentario_revision, documento:sgi_documentos(id, titulo, codigo, activo, created_by, aprobador_id)')
        .eq('id', versionId)
        .single();
      if (vErr || !ver) return json({ error: 'Versión no encontrada' }, 404);
      const doc = ver.documento as unknown as { id: string; titulo: string; codigo: string | null; activo: boolean; created_by: string | null; aprobador_id: string | null } | null;
      if (!doc || doc.activo === false) return json({ ok: true, sent: 0, skipped: 'inactivo' });
      if (ver.estado_aprobacion !== ESTADO_ESPERADO[evento]) return json({ ok: true, sent: 0, skipped: 'estado_no_coincide' });

      const a = cfg.alertas;
      const destinatarios: { persona: Persona; rol: Rol }[] = [];
      const push = (personas: (Persona | null)[], rol: Rol) =>
        personas.forEach(p => { if (p && !destinatarios.some(d => d.persona.id === p.id)) destinatarios.push({ persona: p, rol }); });

      if (evento === 'revision_pendiente' && a.revision_pendiente) push(await resolveRevisores(adminClient, cfg), 'revisor');
      if (evento === 'pendiente_aprobacion' && a.pendiente_aprobacion) push(await resolveAprobadores(adminClient, doc), 'aprobador');
      if (evento === 'aprobado' || evento === 'rechazado') {
        // El autor primero: si además fue el revisor, recibe el mensaje dirigido al autor.
        if (evento === 'aprobado' ? a.aprobado_autor : a.rechazado_autor) push([await getPersona(adminClient, doc.created_by)], 'autor');
        if (evento === 'aprobado' ? a.aprobado_revisor : a.rechazado_revisor) push([await getPersona(adminClient, ver.revisor_id)], 'revisor');
      }

      // Quien hizo la acción no se notifica a sí mismo.
      const finales = destinatarios.filter(d => d.persona.id !== authUser.id);
      if (finales.length === 0) return json({ ok: true, sent: 0, skipped: 'sin_destinatarios' });

      const datos: DocEmail = {
        documentoId: doc.id, titulo: doc.titulo, codigo: doc.codigo, versionNumero: ver.numero_version,
        comentario: ver.comentario_revision, area: cfg.revisor_departamento,
      };
      const result = await sendBatch(resendKey, finales.map(({ persona, rol }) => ({
        to: persona.email,
        subject: circuitoSubject(evento, rol, datos),
        html: buildCircuitoHtml(persona.full_name, evento, rol, datos),
      })));
      return json({ ok: true, ...result });
    }

    // ── SGI documento publicado: todos los usuarios ───────────────────────
    // mode 'send'    → envío real. Los datos se leen de la DB (no se confía en el cliente),
    //                  se respeta notif_config y se marca la versión para no reenviar.
    // mode 'preview' → (admin) devuelve asunto + HTML + cantidad de destinatarios, sin enviar.
    // mode 'test'    → (admin) envía el email de muestra solo al admin que lo pide.
    if (notifType === 'sgi_publicado') {
      const mode: string = body.mode ?? 'send';

      if (mode === 'preview' || mode === 'test') {
        await requireAdminRole(adminClient, authUser.id);
        const sample: SgiPublicado = {
          documentoId: body.documentoId ?? 'preview',
          titulo: String(body.titulo || 'Procedimiento de ejemplo'),
          codigo: body.codigo ?? null,
          versionNumero: body.versionNumero ?? null,
          esNuevo: body.esNuevo !== false,
          mensajeExtra: body.mensajeExtra ?? null,
          obligatoria: body.obligatoria === true,
          carpeta: body.carpeta ? String(body.carpeta) : 'Procedimientos › Calidad',
        };
        const { data: me } = await adminClient.from('profiles').select('full_name, email').eq('id', authUser.id).single();
        if (mode === 'preview') {
          const { count } = await adminClient.from('profiles').select('id', { count: 'exact', head: true }).not('email', 'is', null).or('is_active.eq.true,is_active.is.null');
          return json({ ok: true, subject: sgiPublicadoSubject(sample), html: buildSgiPublicadoHtml(me?.full_name ?? 'Nombre', sample), recipients: count ?? 0 });
        }
        const to = me?.email ?? authUser.email;
        if (!to) return json({ error: 'Tu usuario no tiene email' }, 400);
        await sendEmail(resendKey, to, `[PRUEBA] ${sgiPublicadoSubject(sample)}`, buildSgiPublicadoHtml(me?.full_name ?? '', sample));
        return json({ ok: true, sent: 1, to });
      }

      const { versionId } = body;
      if (!versionId) return json({ error: 'Falta versionId' }, 400);

      const { data: cfg } = await adminClient.from('notif_config').select('enabled, opciones').eq('key', 'sgi_documento_publicado').maybeSingle();
      const op = (cfg?.opciones ?? {}) as Record<string, unknown>;

      const { data: ver, error: vErr } = await adminClient
        .from('sgi_versiones')
        .select('id, documento_id, numero_version, vigente, estado_aprobacion, notificado_at, lectura_notificada_at, documento:sgi_documentos(id, titulo, codigo, acceso, activo, lectura_obligatoria, categoria_id)')
        .eq('id', versionId)
        .single();
      if (vErr || !ver) return json({ error: 'Versión no encontrada' }, 404);
      const doc = ver.documento as unknown as { id: string; titulo: string; codigo: string | null; acceso: string | null; activo: boolean; lectura_obligatoria: boolean; categoria_id: string | null } | null;

      if (!ver.vigente || !doc || doc.activo === false) return json({ ok: true, sent: 0, skipped: 'no_vigente' });
      if (['en_revision', 'pendiente_aprobacion', 'rechazado'].includes(ver.estado_aprobacion)) return json({ ok: true, sent: 0, skipped: 'no_aprobado' });

      // Lectura obligatoria: se avisa siempre a todos (independiente del aviso general y sus filtros),
      // salvo que se desactive explícitamente en Admin › SGI. Tiene su propia marca anti-duplicados.
      const carpeta = await rutaCarpetaSgi(adminClient, doc.categoria_id);
      const obligatoria = doc.lectura_obligatoria === true && op.email_obligatoria !== false;
      const { data: activos, error: pErr } = await adminClient
        .from('profiles')
        .select('full_name, email')
        .not('email', 'is', null)
        .or('is_active.eq.true,is_active.is.null');
      if (pErr) throw pErr;

      if (obligatoria) {
        if (ver.lectura_notificada_at) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });
        const ahora = new Date().toISOString();
        const { data: claimedLect } = await adminClient
          .from('sgi_versiones')
          .update({ lectura_notificada_at: ahora, notificado_at: ver.notificado_at ?? ahora })
          .eq('id', ver.id)
          .is('lectura_notificada_at', null)
          .select('id');
        if (!claimedLect?.length) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });
        const dataOb: SgiPublicado = {
          documentoId: doc.id, titulo: doc.titulo, codigo: doc.codigo, versionNumero: ver.numero_version,
          esNuevo: true, mensajeExtra: (op.mensaje_extra as string) || null, obligatoria: true, carpeta,
        };
        const subjectOb = sgiPublicadoSubject(dataOb);
        const resOb = await sendBatch(resendKey, (activos ?? []).map((p: { full_name: string; email: string }) => ({
          to: p.email, subject: subjectOb, html: buildSgiPublicadoHtml(p.full_name, dataOb),
        })));
        if (resOb.failed) console.error('[send-nc-email] sgi lectura obligatoria fallos:', resOb.failed);
        return json({ ok: true, obligatoria: true, ...resOb });
      }

      if (!cfg?.enabled || !op.email) return json({ ok: true, sent: 0, skipped: 'deshabilitado' });
      if (ver.notificado_at) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });
      if (op.excluir_confidenciales && doc.acceso && doc.acceso !== 'No Confidencial') return json({ ok: true, sent: 0, skipped: 'confidencial' });

      // ¿Primer publicación del documento o revisión de uno existente?
      const { count: previas } = await adminClient
        .from('sgi_versiones')
        .select('id', { count: 'exact', head: true })
        .eq('documento_id', ver.documento_id)
        .neq('id', ver.id)
        .or('estado_aprobacion.eq.aprobado,estado_aprobacion.is.null');
      const esNuevo = (previas ?? 0) === 0;
      if (esNuevo && op.nuevos === false) return json({ ok: true, sent: 0, skipped: 'nuevos_off' });
      if (!esNuevo && op.revisiones === false) return json({ ok: true, sent: 0, skipped: 'revisiones_off' });

      // Marca condicional antes de enviar: dos llamadas simultáneas no pueden enviar dos veces.
      const { data: claimed } = await adminClient
        .from('sgi_versiones')
        .update({ notificado_at: new Date().toISOString() })
        .eq('id', ver.id)
        .is('notificado_at', null)
        .select('id');
      if (!claimed?.length) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });

      const data: SgiPublicado = {
        documentoId: doc.id, titulo: doc.titulo, codigo: doc.codigo, versionNumero: ver.numero_version,
        esNuevo, mensajeExtra: (op.mensaje_extra as string) || null, carpeta,
      };
      const subject = sgiPublicadoSubject(data);
      const result = await sendBatch(resendKey, (activos ?? []).map((p: { full_name: string; email: string }) => ({
        to: p.email, subject, html: buildSgiPublicadoHtml(p.full_name, data),
      })));
      if (result.failed) console.error('[send-nc-email] sgi_publicado fallos:', result.failed);
      return json({ ok: true, ...result });
    }

    // ── NC: múltiples usuarios ─────────────────────────────────────────────
    if (notifType === 'nc') {
      const { userIds, hallazgoNumero, tipo, hallazgoId } = body;
      if (!Array.isArray(userIds) || userIds.length === 0 || !hallazgoNumero || !tipo || !hallazgoId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros NC' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: profiles, error: pErr } = await adminClient.from('profiles').select('id, full_name, email').in('id', userIds).not('email', 'is', null);
      if (pErr) throw pErr;

      const results = await Promise.allSettled(
        (profiles ?? []).map((p: { id: string; full_name: string; email: string }) =>
          sendEmail(resendKey, p.email, `Nueva asignación en ${hallazgoNumero} · Ribeiro 360`, buildNcHtml(p.full_name, hallazgoNumero, tipo, hallazgoId))
        )
      );
      const sent   = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason?.message);
      if (failed.length) console.error('[send-nc-email] nc fallos:', failed);
      return new Response(JSON.stringify({ ok: true, sent, failed: failed.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── NC estado: múltiples usuarios ─────────────────────────────────────
    if (notifType === 'nc_estado') {
      const { userIds, hallazgoNumero, evento, hallazgoId, nuevoPaso } = body;
      if (!Array.isArray(userIds) || userIds.length === 0 || !hallazgoNumero || !evento || !hallazgoId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros NC_ESTADO' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: profiles, error: pErr } = await adminClient.from('profiles').select('id, full_name, email').in('id', userIds).not('email', 'is', null);
      if (pErr) throw pErr;

      const pasoLabel = nuevoPaso ? (PASOS_NC[nuevoPaso] ?? `Paso ${nuevoPaso}`) : '';
      const SUBJECTS: Record<string, string> = {
        avance:  `Hallazgo ${hallazgoNumero} avanzó a ${pasoLabel} · Ribeiro 360`,
        cerrado: `Hallazgo ${hallazgoNumero} cerrado · Ribeiro 360`,
      };

      const results = await Promise.allSettled(
        (profiles ?? []).map((p: { id: string; full_name: string; email: string }) =>
          sendEmail(resendKey, p.email, SUBJECTS[evento] ?? `Actualización en ${hallazgoNumero} · Ribeiro 360`, buildNcEstadoHtml(p.full_name, hallazgoNumero, evento, hallazgoId, nuevoPaso))
        )
      );
      const sent   = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason?.message);
      if (failed.length) console.error('[send-nc-email] nc_estado fallos:', failed);
      return new Response(JSON.stringify({ ok: true, sent, failed: failed.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── SGI: un usuario ────────────────────────────────────────────────────
    if (notifType === 'sgi') {
      const { userId, documentoTitulo, versionNumero, evento, documentoId } = body;
      if (!userId || !documentoTitulo || !evento || !documentoId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros SGI' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: profile, error: pErr } = await adminClient.from('profiles').select('full_name, email').eq('id', userId).single();
      if (pErr || !profile?.email) {
        console.warn('[send-nc-email] SGI: usuario sin email o no encontrado', userId);
        return new Response(JSON.stringify({ ok: true, sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const SUBJECTS: Record<string, string> = {
        pendiente_aprobacion: `Documento pendiente de aprobación · Ribeiro 360`,
        aprobado:             `Documento aprobado · Ribeiro 360`,
        rechazado:            `Documento rechazado · Ribeiro 360`,
      };

      await sendEmail(resendKey, profile.email, SUBJECTS[evento] ?? `Actualización de documento · Ribeiro 360`, buildSgiHtml(profile.full_name, documentoTitulo, versionNumero ?? '', evento, documentoId));
      return new Response(JSON.stringify({ ok: true, sent: 1 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Incidentes: un usuario ─────────────────────────────────────────────
    if (notifType === 'inc') {
      const { userId, incidenteNumero, accionDescripcion, incidenteId } = body;
      if (!userId || !incidenteNumero || !incidenteId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros INC' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: profile, error: pErr } = await adminClient.from('profiles').select('full_name, email').eq('id', userId).single();
      if (pErr || !profile?.email) {
        console.warn('[send-nc-email] INC: usuario sin email o no encontrado', userId);
        return new Response(JSON.stringify({ ok: true, sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      await sendEmail(resendKey, profile.email, `Nueva acción correctiva en ${incidenteNumero} · Ribeiro 360`, buildIncHtml(profile.full_name, incidenteNumero, accionDescripcion ?? '', incidenteId));
      return new Response(JSON.stringify({ ok: true, sent: 1 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Difusión de un Evento recién cargado ──────────────────────────────
    // mode 'send'    → { incidenteId }. Datos y destinatarios se leen en el servidor
    //                  (notif_config 'inc_evento_difusion'); se marca el evento para no reenviar.
    // mode 'preview' → (admin) asunto + HTML de muestra, sin enviar.
    // mode 'test'    → (admin) envía la muestra solo al admin que lo pide.
    if (notifType === 'inc_evento') {
      const mode: string = body.mode ?? 'send';

      if (mode === 'preview' || mode === 'test') {
        await requireAdminRole(adminClient, authUser.id);
        const { data: ultimo } = await adminClient
          .from('inc_incidentes')
          .select('id, numero, fecha, hora_evento, lugar, gerencia, involucrados, nombre_reporta, descripcion, acciones_inmediatas')
          .eq('tipo', 'Evento')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const sample: EventoDifusion = ultimo
          ? {
              id: ultimo.id, numero: ultimo.numero, fecha: ultimo.fecha, hora: ultimo.hora_evento, lugar: ultimo.lugar,
              gerencia: ultimo.gerencia, afectado: (ultimo.involucrados as { nombre?: string }[] | null)?.[0]?.nombre ?? null,
              reporta: ultimo.nombre_reporta, descripcion: ultimo.descripcion, acciones: ultimo.acciones_inmediatas,
              mensajeExtra: body.mensajeExtra ?? null,
            }
          : {
              id: 'preview', numero: `EV-${new Date().getFullYear()}-001`, fecha: new Date().toISOString().slice(0, 10), hora: '10:30',
              lugar: 'Obra de ejemplo', gerencia: 'Servicios', afectado: 'Nombre del afectado', reporta: 'Nombre de quien reporta',
              descripcion: 'Descripción del evento tal como la carga quien lo reporta.',
              acciones: 'Acciones inmediatas tomadas en el lugar.', mensajeExtra: body.mensajeExtra ?? null,
            };
        const { data: me } = await adminClient.from('profiles').select('full_name, email').eq('id', authUser.id).single();
        if (mode === 'preview') {
          // Fotos del último Evento; si no tiene, placeholders para ver cómo quedan en el mail.
          const fotos = ultimo ? await fotosPreview(adminClient, ultimo.id) : [];
          sample.fotos = fotos.length ? fotos : [FOTO_PLACEHOLDER, FOTO_PLACEHOLDER];
          if (!fotos.length) sample.adjuntos = 2;
          return json({ ok: true, subject: eventoSubject(sample), html: buildEventoDifusionHtml(sample), fotosEjemplo: !fotos.length });
        }
        const to = me?.email ?? authUser.email;
        if (!to) return json({ error: 'Tu usuario no tiene email' }, 400);
        const adj = ultimo ? await adjuntosEvento(adminClient, ultimo.id) : { attachments: [], fotos: [], total: 0, noIncluidos: 0 };
        Object.assign(sample, { fotos: adj.fotos, adjuntos: adj.total, noIncluidos: adj.noIncluidos });
        const resTest = await sendConAdjuntos(resendKey, [to], `[PRUEBA] ${eventoSubject(sample)}`, buildEventoDifusionHtml(sample), adj.attachments);
        if (!resTest.sent) return json({ error: 'No se pudo enviar la prueba' }, 502);
        return json({ ok: true, sent: 1, to });
      }

      const { incidenteId } = body;
      if (!incidenteId) return json({ error: 'Falta incidenteId' }, 400);

      const { data: cfg } = await adminClient.from('notif_config').select('enabled, opciones').eq('key', 'inc_evento_difusion').maybeSingle();
      const op = (cfg?.opciones ?? {}) as Record<string, unknown>;
      if (!cfg?.enabled) return json({ ok: true, sent: 0, skipped: 'deshabilitado' });

      const { data: inc, error: iErr } = await adminClient
        .from('inc_incidentes')
        .select('id, tipo, numero, fecha, hora_evento, lugar, gerencia, involucrados, nombre_reporta, descripcion, acciones_inmediatas, created_at, difusion_notificada_at')
        .eq('id', incidenteId)
        .single();
      if (iErr || !inc) return json({ error: 'Evento no encontrado' }, 404);
      if (inc.tipo !== 'Evento') return json({ ok: true, sent: 0, skipped: 'no_evento' });
      if (inc.difusion_notificada_at) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });
      // Solo eventos recién cargados: no se puede disparar la difusión de eventos viejos.
      if (Date.now() - new Date(inc.created_at).getTime() > 24 * 3600 * 1000) return json({ ok: true, sent: 0, skipped: 'antiguo' });

      const destinatarios = await destinatariosDifusion(adminClient, op.emails, op.usuarios_ids);
      if (!destinatarios.length) return json({ ok: true, sent: 0, skipped: 'sin_destinatarios' });

      // Marca condicional antes de enviar: dos llamadas simultáneas no pueden enviar dos veces.
      const { data: claimed } = await adminClient
        .from('inc_incidentes')
        .update({ difusion_notificada_at: new Date().toISOString() })
        .eq('id', inc.id)
        .is('difusion_notificada_at', null)
        .select('id');
      if (!claimed?.length) return json({ ok: true, sent: 0, skipped: 'ya_notificado' });

      const adj = await adjuntosEvento(adminClient, inc.id);
      const data: EventoDifusion = {
        id: inc.id, numero: inc.numero, fecha: inc.fecha, hora: inc.hora_evento, lugar: inc.lugar, gerencia: inc.gerencia,
        afectado: (inc.involucrados as { nombre?: string }[] | null)?.[0]?.nombre ?? null,
        reporta: inc.nombre_reporta, descripcion: inc.descripcion, acciones: inc.acciones_inmediatas,
        adjuntos: adj.total, fotos: adj.fotos, noIncluidos: adj.noIncluidos,
        mensajeExtra: (op.mensaje_extra as string) || null,
      };
      const result = await sendConAdjuntos(resendKey, destinatarios.map(d => d.email), eventoSubject(data), buildEventoDifusionHtml(data), adj.attachments);
      if (result.failed) console.error('[send-nc-email] inc_evento fallos:', result.failed);
      // Historial: resultado del envío (si la columna todavía no existe, solo se loguea)
      const { error: hErr } = await adminClient.from('inc_incidentes').update({ difusion_resultado: { ...result, destinatarios: destinatarios.length, fotos: adj.fotos.length, adjuntos: adj.total, no_incluidos: adj.noIncluidos } }).eq('id', inc.id);
      if (hErr) console.warn('[send-nc-email] inc_evento historial:', hErr.message);
      return json({ ok: true, ...result });
    }

    // ── Cursos: matching por visibilidad ──────────────────────────────────
    if (notifType === 'curso') {
      const { cursoTitulo, cursoId, visRules, destinatariosIds } = body;
      if (!cursoTitulo || !cursoId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros CURSO' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: allProfiles, error: pErr } = await adminClient.from('profiles').select('id, full_name, email, job_title, department, office_location').not('email', 'is', null);
      if (pErr) throw pErr;

      const destSet = new Set<string>(destinatariosIds ?? []);
      const targets = (allProfiles ?? []).filter((p: Record<string, string>) =>
        destSet.has(p.id) || matchesVisibilidad(visRules ?? [], p)
      );

      const results = await Promise.allSettled(
        targets.map((p: Record<string, string>) =>
          sendEmail(resendKey, p.email, `Nuevo curso disponible: ${cursoTitulo} · Ribeiro 360`, buildCursoHtml(p.full_name, cursoTitulo, cursoId))
        )
      );
      const sent = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason?.message);
      if (failed.length) console.error('[send-nc-email] curso fallos:', failed);
      return new Response(JSON.stringify({ ok: true, sent, failed: failed.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Eventos: matching por visibilidad ─────────────────────────────────
    if (notifType === 'evento') {
      const { eventoTitulo, eventoId, eventoFecha, visRules } = body;
      if (!eventoTitulo || !eventoId) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros EVENTO' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: allProfiles, error: pErr } = await adminClient.from('profiles').select('id, full_name, email, job_title, department, office_location').not('email', 'is', null);
      if (pErr) throw pErr;

      const targets = (allProfiles ?? []).filter((p: Record<string, string>) =>
        matchesVisibilidad(visRules ?? [], p)
      );

      const results = await Promise.allSettled(
        targets.map((p: Record<string, string>) =>
          sendEmail(resendKey, p.email, `Nuevo evento: ${eventoTitulo} · Ribeiro 360`, buildEventoHtml(p.full_name, eventoTitulo, eventoFecha ?? '', eventoId))
        )
      );
      const sent = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason?.message);
      if (failed.length) console.error('[send-nc-email] evento fallos:', failed);
      return new Response(JSON.stringify({ ok: true, sent, failed: failed.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Publicacion Social: todos los usuarios ─────────────────────────────
    if (notifType === 'publicacion') {
      const { titulo, tipo, id, testEmail } = body;
      if (!titulo) {
        return new Response(JSON.stringify({ error: 'Faltan parámetros PUBLICACION' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      let targets: { full_name: string; email: string }[];
      if (testEmail) {
        targets = [{ full_name: 'Juan', email: testEmail }];
      } else {
        const { data: allProfiles, error: pErr } = await adminClient.from('profiles').select('id, full_name, email').not('email', 'is', null);
        if (pErr) throw pErr;
        targets = allProfiles ?? [];
      }

      const subject = tipo === 'foto'
        ? `Nueva foto publicada: "${titulo}" · Ribeiro 360`
        : `Nuevo anuncio: "${titulo}" · Ribeiro 360`;

      const results = await Promise.allSettled(
        targets.map((p: { full_name: string; email: string }) =>
          sendEmail(resendKey, p.email, subject, buildPublicacionHtml(p.full_name, titulo, tipo ?? 'anuncio'))
        )
      );
      const sent = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason?.message);
      if (failed.length) console.error('[send-nc-email] publicacion fallos:', failed);
      return new Response(JSON.stringify({ ok: true, sent, failed: failed.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: `notifType desconocido: ${notifType}` }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno';
    if (message === 'FORBIDDEN') {
      return new Response(JSON.stringify({ error: 'Requiere rol admin' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    if (message === 'UNAUTHORIZED') {
      return new Response(JSON.stringify({ error: 'No autenticado' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    console.error('[send-nc-email]', message);
    return new Response(JSON.stringify({ error: 'Error interno del servidor' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
