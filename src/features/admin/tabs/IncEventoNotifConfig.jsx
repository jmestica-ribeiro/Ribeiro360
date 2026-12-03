import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Save, Send, CheckCircle, Users, X, AtSign, History } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast, LoadingSpinner, Select, EmptyState } from '../../../components/common';
import { fetchDirectorioProfiles } from '../../../services/usuariosService';
import { fetchDifusionesEventos } from '../../../services/incidentesService';
import {
  fetchNotifConfig,
  saveNotifConfig,
  emailEventoDifusion,
  NOTIF_INC_EVENTO,
  INC_EVENTO_DEFAULTS,
} from '../../../services/notifConfigService';
import './SgiNotifConfig.css';
import './IncEventoNotifConfig.css';

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const Switch = ({ on, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={!!on}
    aria-label={label}
    className={`adm-switch${on ? ' on' : ''}`}
    onClick={() => onChange(!on)}
  >
    <span className="adm-switch-thumb" />
  </button>
);

const fechaHora = (iso) => (iso
  ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

function estadoEnvio(ev) {
  const r = ev.difusion_resultado;
  if (!ev.difusion_notificada_at) return { label: 'No enviado', tone: 'neutral' };
  if (!r) return { label: 'Enviado', tone: 'success' };
  if (r.failed && !r.sent) return { label: 'Falló', tone: 'danger' };
  if (r.failed) return { label: 'Parcial', tone: 'warning' };
  return { label: 'Enviado', tone: 'success' };
}

/** Historial de envíos: últimos Eventos cargados y el resultado de su difusión. */
const HistorialDifusion = () => {
  const [eventos, setEventos] = useState(null);
  useEffect(() => {
    fetchDifusionesEventos().then(({ data }) => setEventos(data));
  }, []);

  return (
    <div className="ince-historial">
      <h4 className="sgin-label">
        <History size={14} strokeWidth={1.5} aria-hidden="true" /> Historial de envíos
      </h4>
      {eventos === null ? (
        <LoadingSpinner />
      ) : eventos.length === 0 ? (
        <EmptyState message="Todavía no se cargaron Eventos. Cuando se registre uno, vas a ver acá si se difundió y a cuántos correos." />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Cargado</th>
                <th>Enviado</th>
                <th>Destinatarios</th>
                <th>Fotos / adjuntos</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map(ev => {
                const r = ev.difusion_resultado;
                const est = estadoEnvio(ev);
                return (
                  <tr key={ev.id}>
                    <td>
                      <Link to={`/sgi/incidentes/${ev.id}`} className="ince-link">{ev.numero}</Link>
                      {ev.lugar && <span className="ince-sub">{ev.lugar}</span>}
                    </td>
                    <td>{fechaHora(ev.created_at)}</td>
                    <td>{fechaHora(ev.difusion_notificada_at)}</td>
                    <td>{r ? (r.failed ? `${r.sent} de ${r.destinatarios}` : r.destinatarios ?? r.sent) : '—'}</td>
                    <td>{r ? `${r.fotos ?? 0} / ${r.adjuntos ?? 0}${r.no_incluidos ? ` (${r.no_incluidos} sin incluir)` : ''}` : '—'}</td>
                    <td><span className={`adm-badge ${est.tone}`}>{est.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/**
 * Admin › SGI: difusión por email de los Eventos recién cargados
 * a una lista de correos (libres y/o usuarios de la intranet).
 */
const IncEventoNotifConfig = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [personas, setPersonas] = useState([]);
  const [emailInput, setEmailInput] = useState('');
  const [emailError, setEmailError] = useState(null);

  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState(false);
  const [testState, setTestState] = useState('idle');

  useEffect(() => {
    fetchNotifConfig(NOTIF_INC_EVENTO).then(({ data }) => {
      const op = { ...INC_EVENTO_DEFAULTS.opciones, ...(data?.opciones || {}) };
      const cfg = {
        enabled: data?.enabled ?? INC_EVENTO_DEFAULTS.enabled,
        opciones: {
          emails: Array.isArray(op.emails) ? op.emails : [],
          usuarios_ids: Array.isArray(op.usuarios_ids) ? op.usuarios_ids : [],
          mensaje_extra: op.mensaje_extra ?? '',
        },
      };
      setSaved(cfg);
      setForm(cfg);
    });
    fetchDirectorioProfiles().then(({ data }) => setPersonas(data));
  }, []);

  const op = form?.opciones;
  const setOp = (k, v) => setForm(f => ({ ...f, opciones: { ...f.opciones, [k]: v } }));
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);

  const personaOptions = useMemo(() => personas.map(p => ({
    value: p.id,
    label: p.full_name || p.email,
    description: [p.job_title, p.department].filter(Boolean).join(' · ') || undefined,
  })), [personas]);

  // Cantidad real de casillas (sin repetir un usuario que además figure como correo libre)
  const totalDestinatarios = useMemo(() => {
    if (!op) return 0;
    const set = new Set(op.emails.map(e => e.toLowerCase()));
    op.usuarios_ids.forEach(id => {
      const p = personas.find(x => x.id === id);
      set.add(p?.email ? p.email.toLowerCase() : `id:${id}`);
    });
    return set.size;
  }, [op, personas]);

  // Vista previa: la genera la Edge Function con el último Evento cargado
  const mensajeExtra = op?.mensaje_extra ?? '';
  const ready = !!form;
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data, error } = await emailEventoDifusion('preview', { mensajeExtra });
      if (cancelled) return;
      if (error || !data?.html) { setPreviewError(true); return; }
      setPreviewError(false);
      setPreview(data);
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [mensajeExtra, ready]);

  const agregarEmails = () => {
    const partes = emailInput.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (!partes.length) return;
    const invalidos = partes.filter(e => !EMAIL_RE.test(e));
    const existentes = new Set(op.emails.map(e => e.toLowerCase()));
    const nuevos = [];
    partes.filter(e => EMAIL_RE.test(e)).forEach(e => {
      if (!existentes.has(e.toLowerCase())) { existentes.add(e.toLowerCase()); nuevos.push(e); }
    });
    if (nuevos.length) setOp('emails', [...op.emails, ...nuevos]);
    setEmailInput(invalidos.join(', '));
    setEmailError(invalidos.length ? `Correo inválido: ${invalidos.join(', ')}` : null);
  };

  const quitarEmail = (email) => setOp('emails', op.emails.filter(e => e !== email));

  const handleSave = async () => {
    setSaving(true);
    const payload = { ...form, opciones: { ...form.opciones, mensaje_extra: form.opciones.mensaje_extra.trim() } };
    const { error } = await saveNotifConfig(NOTIF_INC_EVENTO, payload, profile?.id);
    setSaving(false);
    if (error) return showToast('No se pudo guardar la difusión de eventos', 'error');
    setSaved(payload);
    setForm(payload);
    showToast('Difusión de eventos guardada', 'success');
  };

  const handleTest = async () => {
    setTestState('sending');
    const { data, error } = await emailEventoDifusion('test', { mensajeExtra });
    if (error) { setTestState('idle'); return showToast('No se pudo enviar el email de prueba', 'error'); }
    setTestState('sent');
    showToast(`Email de prueba enviado a ${data?.to ?? 'tu casilla'}`, 'success');
    setTimeout(() => setTestState('idle'), 4000);
  };

  if (!form) return <section className="adm-section"><LoadingSpinner /></section>;

  const activo = form.enabled && totalDestinatarios > 0;

  return (
    <section className="adm-section ince-config">
      <div className="admin-list-header">
        <div>
          <h3>
            Difusión de eventos{' '}
            <span className={`adm-badge ${activo ? 'success' : 'neutral'}`}>{activo ? 'Activo' : 'Apagado'}</span>
          </h3>
          <p className="adm-panel-desc">
            Cuando se registra un nuevo Evento (incidente tipo “Evento”), se envía un email con el detalle a esta lista.
          </p>
        </div>
        <Switch on={form.enabled} onChange={v => setForm(f => ({ ...f, enabled: v }))} label="Activar difusión de eventos" />
      </div>

      <div className={`sgin-grid${form.enabled ? '' : ' is-off'}`}>
        <div className="sgin-config">
          <h4 className="sgin-label">Correos</h4>
          <div className="form-group">
            <label htmlFor="ince-email">Agregar correos (pueden ser externos)</label>
            <div className="ince-email-add">
              <input
                id="ince-email"
                type="text"
                className="form-control"
                value={emailInput}
                onChange={e => { setEmailInput(e.target.value); if (emailError) setEmailError(null); }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); agregarEmails(); } }}
                onBlur={() => emailInput.trim() && agregarEmails()}
                placeholder="nombre@empresa.com — Enter para agregar"
              />
              <button type="button" className="adm-pill-btn" onClick={agregarEmails} disabled={!emailInput.trim()}>Agregar</button>
            </div>
            {emailError && <span className="ince-error">{emailError}</span>}
            {op.emails.length > 0 && (
              <ul className="ince-chips">
                {op.emails.map(email => (
                  <li key={email} className="ince-chip">
                    <AtSign size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>{email}</span>
                    <button type="button" onClick={() => quitarEmail(email)} aria-label={`Quitar ${email}`}><X size={12} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <h4 className="sgin-label">Usuarios de la intranet</h4>
          <div className="form-group">
            <Select
              id="ince-usuarios"
              multiple
              searchable
              value={op.usuarios_ids}
              onChange={v => setOp('usuarios_ids', v || [])}
              placeholder="Buscar personas…"
              options={personaOptions}
            />
          </div>

          {totalDestinatarios === 0 && <p className="sgin-warn">Sin destinatarios no se envía ningún email.</p>}

          <div className="form-group sgin-msg">
            <label htmlFor="ince-mensaje">Mensaje adicional en el email (opcional)</label>
            <textarea
              id="ince-mensaje"
              className="form-control"
              rows={3}
              maxLength={500}
              value={op.mensaje_extra}
              onChange={e => setOp('mensaje_extra', e.target.value)}
              placeholder="Ej: Por favor, revisen el evento y coordinen las acciones con el área."
            />
          </div>

          <div className="sgin-actions">
            <button type="button" className="btn-primary" onClick={handleSave} disabled={!dirty || saving}>
              <Save size={16} /> {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" className="adm-pill-btn" onClick={handleTest} disabled={testState !== 'idle'} title="Envía el email de muestra solo a tu casilla">
              {testState === 'sent'
                ? <><CheckCircle size={14} strokeWidth={1.5} /> Enviado</>
                : <><Send size={14} strokeWidth={1.5} /> {testState === 'sending' ? 'Enviando…' : 'Enviarme una prueba'}</>}
            </button>
            {dirty && <span className="sgin-dirty">Cambios sin guardar</span>}
          </div>
        </div>

        <div className="sgin-preview">
          <div className="sgin-mail">
            <div className="sgin-mail-head">
              <span><strong>De:</strong> Ribeiro 360 &lt;notificaciones@notificaciones.ribeiro.ar&gt;</span>
              <span><strong>Para:</strong> <Users size={12} strokeWidth={1.5} /> {totalDestinatarios} {totalDestinatarios === 1 ? 'destinatario' : 'destinatarios'}</span>
              <span className="sgin-mail-subject">{preview?.subject ?? 'Generando vista previa…'}</span>
            </div>
            {previewError ? (
              <div className="sgin-mail-error">No se pudo generar la vista previa. Verificá que la Edge Function <code>send-nc-email</code> esté desplegada con la última versión.</div>
            ) : preview?.html ? (
              <iframe title="Vista previa del email de evento" className="sgin-mail-frame" srcDoc={preview.html} sandbox="" />
            ) : (
              <div className="sgin-mail-loading"><LoadingSpinner /></div>
            )}
            <p className="sgin-note"><Mail size={12} strokeWidth={1.5} /> La vista previa usa el último Evento cargado como ejemplo
              {preview?.fotosEjemplo ? ' (las fotos son ilustrativas: todavía no hay Eventos con fotos)' : ''}.</p>
          </div>
        </div>
      </div>

      <HistorialDifusion />
    </section>
  );
};

export default IncEventoNotifConfig;
