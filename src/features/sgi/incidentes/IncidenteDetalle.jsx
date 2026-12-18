import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { formatFecha, hoyISO } from '../../../lib/fechas';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, ChevronRight, Loader2, Search, User, Upload, X, Camera, HelpCircle, GitBranch, FileText, Paperclip, Trash2 } from 'lucide-react';
import IncidenteInformePDF from './IncidenteInformePDF';
import SistemicoPicker from './SistemicoPicker';
import { useAuth } from '../../../contexts/AuthContext';
import { useConfirm } from '../../../contexts/ConfirmContext';
import { useToast } from '../../../contexts/ToastContext';
import { notificarAccionIncidente } from '../../../lib/notificaciones';
import { AccessDeniedModal, Select, SubmitButton, FieldError } from '../../../components/common';
import { useRequiredFields } from '../../../hooks/useRequiredFields';
import { matchGerencia } from '../../../lib/gerencias';
import {
  fetchIncidentesProfiles, fetchCentrosDeCostos,
  countIncidentesByYear, fetchIncidente, insertIncidenteConNumeroUnico, updateIncidente, deleteIncidente,
  fetchAcciones, insertAccionConCodigoUnico, updateAccion, deleteAccion,
  fetchAccionesRectificativas, updateVerifAccion,
  fetchHitos, fetchHitosResumen, insertHito, deleteHito,
  fetch5P, insert5P, delete5P,
  fetchTimeline, insertTimeline, updateTimeline, deleteTimeline,
  uploadIncAdjunto, getSignedUrl, getSignedUrls,
} from '../../../services/incidentesService';
import './IncidenteDetalle.css';
import '../nc/NCFormRedesign.css';
import './IncidenteFormRedesign.css';

/* ── Constants ──────────────────────────────────────────────────────────────── */
const STEPS = [
  { num: 1, label: 'Registrar el Incidente' },
  { num: 2, label: 'Evidencias' },
  { num: 3, label: 'Designar el Equipo de Análisis' },
  { num: 4, label: 'Análisis de Causa Raíz' },
  { num: 5, label: 'Plan de Trabajo' },
  { num: 6, label: 'Verificar la Eficacia' },
];

const CLASIF_COLORS = {
  Ninguna:   { color: '#6B7280', rgb: '107,114,128' },
  Menor:     { color: '#10B981', rgb: '16,185,129' },
  Relevante: { color: '#F59E0B', rgb: '245,158,11' },
  Crítica:   { color: '#E71D36', rgb: '231,29,54' },
  Mayor:     { color: '#8B5CF6', rgb: '139,92,246' },
};

const TIPOS_INCIDENTE = ['Personal', 'Vehicular', 'Ambiental', 'Industrial'];
const CLASIFICACIONES = ['Ninguna', 'Menor', 'Relevante', 'Crítica', 'Mayor'];
const GERENCIAS = ['Servicios', 'Obras', 'CMASS', 'Administración, Finanzas y TI', 'RRHH', 'Institucional'];
const MAX_FOTOS = 6;

const TIPOS_LESION = ['Corte / Laceración', 'Golpe / Contusión', 'Quemadura', 'Caída', 'Aplastamiento', 'Fractura', 'Torcedura / Esguince', 'Inhalación / Intoxicación', 'Proyección', 'Atrapamiento', 'Salpicadura', 'Otro'];
const PARTES_CUERPO = ['Cabeza', 'Cuello', 'Hombro', 'Brazo', 'Codo', 'Antebrazo', 'Muñeca', 'Mano / Dedos', 'Tórax / Pecho', 'Espalda / Columna', 'Abdomen', 'Cadera', 'Muslo / Pierna', 'Rodilla', 'Tobillo', 'Pie / Dedos', 'Ojos / Cara', 'Múltiples'];

const EMPTY_FORM = {
  tipo:                     'Incidente',
  numero:                   '',
  fecha:                    hoyISO(),
  hora_evento:              '',
  lugar:                    '',
  tarea_obra_servicio:      '',
  interno_vehiculo:         '',
  cliente_id:               '',
  nro_contrato:             '',
  contrato_na:              false,
  tipo_incidente:           '',
  clasificacion:            '',
  alto_potencial:           null,
  descripcion:              '',
  responsable_seguimiento_id: '',
  gerencia:                 '',
  sitio:                    '',
  emisor_id:                '',
  responsable_verif:        [],
  lecciones_aprendidas:     '',
  lesion_na:                false,
  involucrados:             [],
  tipo_lesion:              '',
  parte_cuerpo:             [],
  atencion_medica:          false,
  accidente_itinere:        false,
};

/* ── Toast ──────────────────────────────────────────────────────────────────── */
function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className={`incd-toast${type ? ` ${type}` : ''}`}>
      {type === 'success' && <Check size={16} />}
      {message}
    </div>
  );
}

/* ── Step Placeholder ───────────────────────────────────────────────────────── */
function StepPlaceholder({ step }) {
  return (
    <div className="incd-placeholder">
      <div className="incd-placeholder-icon"><Clock size={28} /></div>
      <h4>En desarrollo</h4>
      <p>El paso {step?.num} — <em>{step?.label}</em> — estará disponible próximamente.</p>
    </div>
  );
}

/* ── Stepper ────────────────────────────────────────────────────────────────── */
function Stepper({ steps, currentStep, pasoActual, isNew, sinInvestigacion, onStepClick }) {
  return (
    <div className="incd-stepper">
      {steps.map((s, i) => {
        const isNaStep    = sinInvestigacion && s.num > 2;
        const isCompleted = !isNaStep && s.num < pasoActual;
        const isCurrent   = s.num === currentStep;
        const isDisabled  = isNaStep || (isNew ? s.num > 1 : s.num > pasoActual);
        return (
          <React.Fragment key={s.num}>
            <div
              className={`incd-step-item${isCompleted ? ' completed' : ''}${isCurrent ? ' current' : ''}${isDisabled ? ' disabled' : ''}${isNaStep ? ' na' : ''}`}
              onClick={() => !isDisabled && onStepClick(s.num)}
              title={isNaStep ? 'No aplica — incidente cerrado sin investigación' : isDisabled ? 'Completa los pasos anteriores primero' : s.label}
            >
              <div className="incd-step-indicator">
                {isNaStep ? '—' : isCompleted ? <Check size={13} /> : s.num}
              </div>
              <div className="incd-step-info">
                <div className="incd-step-num">Paso {s.num}</div>
                <div className="incd-step-label">{s.label}</div>
              </div>
            </div>
            {i < steps.length - 1 && <div className={`incd-step-connector${s.num < pasoActual && !sinInvestigacion ? ' done' : ''}`} />}
          </React.Fragment>
        );
      })}
    </div>
  );
}

/* ── Person Picker Modal ────────────────────────────────────────────────────── */
function PersonPickerModal({ profiles, onSelect, onClose, title, multi = false, selectedIds = [] }) {
  const [query, setQuery] = useState('');
  const [localSelected, setLocalSelected] = useState(selectedIds);
  const inputRef = useRef(null);
  const PAGE_SIZE = 6;

  useEffect(() => {
    inputRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const handle = (e) => { if (e.key === 'Escape') { if (multi) onSelect(localSelected); onClose(); } };
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, [onClose, multi, localSelected, onSelect]);

  const searching = query.trim().length > 0;
  const matched = searching
    ? profiles.filter(p => [p.full_name, p.job_title, p.department, p.office_location].some(v => v?.toLowerCase().includes(query.toLowerCase())))
    : profiles;
  const visible = searching ? matched : matched.slice(0, PAGE_SIZE);
  const hidden  = searching ? 0 : Math.max(0, matched.length - PAGE_SIZE);

  const getInitials = (name) => name?.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const toggle = (id) => setLocalSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  return createPortal(
    <div className="incd-picker-overlay" onMouseDown={e => { if (e.target === e.currentTarget) { if (multi) onSelect(localSelected); onClose(); } }}>
      <div className="incd-picker-modal">
        <div className="incd-picker-header">
          <h4>{title}</h4>
          <button className="incd-picker-close" onClick={() => { if (multi) onSelect(localSelected); onClose(); }}><X size={16} /></button>
        </div>
        <div className="incd-picker-search">
          <Search size={14} className="incd-picker-search-icon" />
          <input ref={inputRef} type="text" placeholder="Buscar por nombre, cargo, gerencia..." value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <ul className="incd-picker-list">
          {visible.length === 0 && <li className="incd-picker-empty">Sin resultados</li>}
          {visible.map(p => {
            const checked = multi && localSelected.includes(p.id);
            return (
              <li key={p.id} className={`incd-picker-item${checked ? ' checked' : ''}`}
                onClick={() => { if (multi) toggle(p.id); else { onSelect(p); onClose(); } }}>
                {multi && <div className={`incd-picker-checkbox${checked ? ' on' : ''}`}>{checked && <Check size={11} />}</div>}
                <div className="incd-picker-avatar">
                  {p.avatar_url ? <img src={p.avatar_url} alt={p.full_name} /> : <span>{getInitials(p.full_name)}</span>}
                </div>
                <div className="incd-picker-info">
                  <span className="incd-picker-name">{p.full_name}</span>
                  {p.job_title && <span className="incd-picker-meta">{p.job_title}</span>}
                  {(p.department || p.office_location) && (
                    <span className="incd-picker-meta muted">{[p.department, p.office_location].filter(Boolean).join(' · ')}</span>
                  )}
                </div>
              </li>
            );
          })}
          {hidden > 0 && (
            <li className="incd-picker-hint"><Search size={13} /> Buscá para ver {hidden} usuario{hidden !== 1 ? 's' : ''} más</li>
          )}
        </ul>
        {multi && (
          <div className="incd-picker-footer">
            <span>{localSelected.length} seleccionado{localSelected.length !== 1 ? 's' : ''}</span>
            <button className="incd-picker-confirm" onClick={() => { onSelect(localSelected); onClose(); }}>Confirmar</button>
          </div>
        )}
      </div>
    </div>,
    document.getElementById('portal-root')
  );
}

/* ── Main Component ─────────────────────────────────────────────────────────── */
export default function IncidenteDetalle() {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isNew = !id;
  const { user, profile, isAdmin, isSgiWriter } = useAuth();

  // Borrado definitivo: solo administradores de SGI (RLS is_sgi_admin()); arrastra todo lo asociado.
  const { toast: appToast } = useToast();
  const [eliminando, setEliminando] = useState(false);
  const handleEliminarRegistro = async () => {
    const nombre = form.numero ? `el registro ${form.numero}` : 'este registro';
    const ok = await confirm({
      message: `¿Eliminar ${nombre} de forma definitiva? Se borran también sus acciones, hitos, 5P y línea de tiempo. No se puede deshacer.`,
      destructive: true,
    });
    if (!ok) return;
    setEliminando(true);
    const { error } = await deleteIncidente(id);
    setEliminando(false);
    if (error) return appToast.error('No se pudo eliminar', { description: error.message });
    appToast.success(`${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} eliminado`);
    navigate('/sgi/incidentes', { replace: true });
  };

  const [loading, setLoading]       = useState(!isNew);
  const [saving, setSaving]         = useState(false);
  const [toast, setToast]           = useState(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [incEstado, setIncEstado]   = useState('abierto');
  const [sinInvestigacion, setSinInvestigacion] = useState(false);
  const [showPDF, setShowPDF]       = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [pasoActual, setPasoActual] = useState(1);

  const tipoFromQuery = searchParams.get('tipo');
  const [form, setForm]         = useState({ ...EMPTY_FORM, ...(tipoFromQuery ? { tipo: tipoFromQuery } : {}) });
  const [step2, setStep2]       = useState({ responsable_analisis_id: '', participantes: [] });
  const [step2Picker, setStep2Picker] = useState(null); // 'responsable' | 'participante'
  const [step3, setStep3]       = useState({
    tecnica: '5_porques',
    porques: ['', '', '', '', ''],
    causa_raiz: '',
    sistemico_causas: [],
    adjunto: null,
  });

  const [profiles, setProfiles] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [gerencias, setGerencias] = useState([]);
  const [sitios, setSitios]     = useState([]);

  /* fotos pendientes de subir */
  const [pendingFotos, setPendingFotos]       = useState([]); // { file, preview }
  const [savedFotos, setSavedFotos]           = useState([]); // paths guardados en DB
  const fotoRef = useRef(null);

  /* acciones (paso 5) */
  const [acciones, setAcciones]               = useState([]);
  const [accionesLoading, setAccionesLoading] = useState(false);
  const [showAccionModal, setShowAccionModal] = useState(false);
  const [editingAccion, setEditingAccion]     = useState(null);
  const [accionForm, setAccionForm]           = useState({ descripcion: '', responsable_id: '', fecha_vencimiento: '', avance: 0 });
  const [accionPicker, setAccionPicker]       = useState(false);
  const [seleccionarVerif, setSeleccionarVerif] = useState(null);

  /* verificación de eficacia (paso 6) */
  const [accionesVerif, setAccionesVerif]     = useState({});
  const step6FileRefs                         = useRef({});
  const [confirmRectif, setConfirmRectif]     = useState(null);
  const [rectifForm, setRectifForm]           = useState({ responsable_id: '', fecha_vencimiento: '' });
  const [rectifPicker, setRectifPicker]       = useState(false);

  const clasifColor = CLASIF_COLORS[form.clasificacion] || null;

  /* ── Lookups ── */
  useEffect(() => {
    Promise.all([
      fetchIncidentesProfiles(),
      fetchCentrosDeCostos(),
    ]).then(([p, c]) => {
      if (p.data) {
        setProfiles(p.data);
        setGerencias([...new Set(p.data.map(x => x.department).filter(Boolean))].sort());
        setSitios([...new Set(p.data.map(x => x.office_location).filter(Boolean))].sort());
      }
      if (c.data) setClientes(c.data);
    });
  }, []);

  /* ── Default emisor ── */
  useEffect(() => {
    if (!isNew || !user?.id) return;
    setForm(f => ({
      ...f,
      emisor_id: f.emisor_id || user.id,
      gerencia:  f.gerencia  || matchGerencia(profile?.department, GERENCIAS),
      sitio:     f.sitio     || profile?.office_location || '',
    }));
  }, [isNew, user?.id, profile?.department, profile?.office_location]);

  /* ── Auto-numero ── */
  useEffect(() => {
    if (!isNew) return;
    const gen = async () => {
      const year   = new Date().getFullYear();
      const { count } = await countIncidentesByYear(year);
      setForm(f => ({ ...f, numero: `INC-${year}-${String((count || 0) + 1).padStart(3, '0')}` }));
    };
    gen();
  }, [isNew]);

  /* ── Load existing ── */
  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([fetchIncidente(id), fetchAcciones(id)])
      .then(([{ data, error }, { data: accionesData }]) => {
        if (error) { console.error(error); setLoading(false); setAccessDenied(true); return; }
        if (data) {
          const participantesAnalisis = (() => { try { return Array.isArray(data.participantes_analisis) ? data.participantes_analisis : JSON.parse(data.participantes_analisis || '[]'); } catch { return []; } })();
          const involucradosIds = Array.isArray(data.involucrados) ? data.involucrados.map(i => i?.id).filter(Boolean) : [];
          const responsablesVerif = Array.isArray(data.responsable_verif) ? data.responsable_verif : [];
          const accionesResponsableIds = (accionesData || []).map(a => a.responsable_id).filter(Boolean);
          const participanteIds = [
            data.emisor_id,
            data.responsable_seguimiento_id,
            data.responsable_analisis_id,
            ...participantesAnalisis,
            ...responsablesVerif,
            ...involucradosIds,
            ...accionesResponsableIds,
          ].filter(Boolean);
          const tieneAcceso = isAdmin || isSgiWriter || participanteIds.includes(user?.id);
          if (!tieneAcceso) { setAccessDenied(true); setLoading(false); return; }

          setIncEstado(data.estado || 'abierto');
          setSinInvestigacion(data.sin_investigacion || false);
          setPasoActual(data.paso_actual || 1);
          setCurrentStep(data.paso_actual || 1);
          setForm({
            tipo:                       data.tipo                    || 'Incidente',
            numero:                     data.numero                  || '',
            fecha:                      data.fecha                   || hoyISO(),
            hora_evento:                data.hora_evento             || '',
            lugar:                      data.lugar                   || '',
            tarea_obra_servicio:        data.tarea_obra_servicio     || '',
            interno_vehiculo:           data.interno_vehiculo        || '',
            cliente_id:                 data.cliente_id              || '',
            nro_contrato:               data.nro_contrato === 'N/A' ? '' : (data.nro_contrato || ''),
            contrato_na:                data.nro_contrato === 'N/A',
            tipo_incidente:             data.tipo_incidente          || '',
            clasificacion:              data.clasificacion           || '',
            alto_potencial:             data.alto_potencial          ?? null,
            descripcion:                data.descripcion             || '',
            equipo_analisis:            (() => { try { return Array.isArray(data.equipo_analisis) ? data.equipo_analisis : JSON.parse(data.equipo_analisis || '[]'); } catch { return []; } })(),
            responsable_seguimiento_id: data.responsable_seguimiento_id || '',
            gerencia:                   data.gerencia                || '',
            sitio:                      data.sitio                   || '',
            emisor_id:                  data.emisor_id               || '',
            responsable_verif:          Array.isArray(data.responsable_verif) ? data.responsable_verif : [],
            lecciones_aprendidas:       data.lecciones_aprendidas || '',
            lesion_na:                  data.lesion_na                || false,
            involucrados:               Array.isArray(data.involucrados) ? data.involucrados
                                          : (data.lesionado_id ? [{ id: data.lesionado_id, nombre: '' }] : []),
            tipo_lesion:                data.tipo_lesion              || '',
            parte_cuerpo:               Array.isArray(data.parte_cuerpo) ? data.parte_cuerpo : (data.parte_cuerpo ? [data.parte_cuerpo] : []),
            atencion_medica:            data.atencion_medica          || false,
            accidente_itinere:          data.accidente_itinere        || false,
          });
          // Inicializar estado del picker de verificación
          if (data.paso_actual >= 5) {
            const rv = Array.isArray(data.responsable_verif) ? data.responsable_verif : [];
            setSeleccionarVerif(rv.length > 0 ? true : false);
          }
          setSavedFotos(
            [data.foto_1, data.foto_2, data.foto_3, data.foto_4, data.foto_5, data.foto_6].filter(Boolean)
          );
          setStep2({
            responsable_analisis_id: data.responsable_analisis_id || '',
            participantes: (() => { try { return Array.isArray(data.participantes_analisis) ? data.participantes_analisis : JSON.parse(data.participantes_analisis || '[]'); } catch { return []; } })(),
          });
          setStep3({
            tecnica: data.acr_tecnica || '5_porques',
            porques: (() => { const raw = Array.isArray(data.acr_porques) ? data.acr_porques.map(p => p || '') : []; while (raw.length < 5) raw.push(''); return raw; })(),
            causa_raiz: data.acr_causa_raiz || '',
            sistemico_causas: (() => { try { return Array.isArray(data.acr_sistemico_causas) ? data.acr_sistemico_causas : JSON.parse(data.acr_sistemico_causas || '[]'); } catch { return []; } })(),
            adjunto: data.acr_adjunto || null,
          });
        }
        setLoading(false);
      });
  }, [id, user?.id, isAdmin, isSgiWriter]);

  const showToast = useCallback((msg, type = 'success') => setToast({ message: msg, type }), []);

  /* ── Fetch acciones (pasos 5 y 6) ── */
  const loadAcciones = useCallback(async () => {
    if (!id) return;
    setAccionesLoading(true);
    const { data } = await fetchAcciones(id);
    setAcciones(data || []);
    const verif = {};
    for (const a of data || []) {
      verif[a.id] = {
        eficaz:   a.verif_eficaz ?? null,
        fecha:    a.verif_fecha || '',
        detalle:  a.verif_detalle || '',
        adjuntos: [a.verif_adjunto_1, a.verif_adjunto_2, a.verif_adjunto_3].filter(Boolean),
        files:    [],
        saving:   false,
      };
    }
    setAccionesVerif(verif);
    setAccionesLoading(false);
  }, [id]);

  useEffect(() => {
    if ((currentStep === 5 || currentStep === 6) && !isNew) loadAcciones();
  }, [currentStep, loadAcciones, isNew]);

  const esResponsableCalidad = profiles.find(p => p.id === user?.id)?.job_title === 'Responsable de Calidad';
  const canVerif = (form.responsable_verif || []).includes(user?.id) ||
    ((form.responsable_verif || []).length === 0 && esResponsableCalidad);

  /* ── Save paso 1 ── */
  const handleSavePaso1 = async (advance = false) => {
    if (!form.descripcion.trim()) return;
    setSaving(true);
    try {
      /* subir fotos pendientes */
      const fotoPaths = [...savedFotos];
      for (const { file } of pendingFotos) {
        if (fotoPaths.length >= MAX_FOTOS) break;
        const ext  = file.name.split('.').pop();
        const path = `incidentes/${id || 'nuevo'}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: upErr } = await uploadIncAdjunto(path, file);
        if (!upErr) fotoPaths.push(path);
      }
      setPendingFotos([]);

      const payload = {
        numero:                     form.numero,
        fecha:                      form.fecha           || null,
        hora_evento:                form.hora_evento     || null,
        lugar:                      form.lugar           || null,
        tarea_obra_servicio:        form.tarea_obra_servicio || null,
        interno_vehiculo:           form.interno_vehiculo || null,
        cliente_id:                 form.cliente_id      || null,
        nro_contrato:               form.contrato_na ? 'N/A' : (form.nro_contrato || null),
        tipo_incidente:             form.tipo_incidente  || null,
        clasificacion:              form.clasificacion   || null,
        alto_potencial:             ['Ninguna','Menor','Relevante'].includes(form.clasificacion) ? form.alto_potencial : null,
        descripcion:                form.descripcion,
        responsable_seguimiento_id: form.responsable_seguimiento_id || null,
        gerencia:                   form.gerencia        || null,
        sitio:                      form.sitio           || null,
        emisor_id:                  form.emisor_id       || null,
        lesion_na:                  form.lesion_na       || false,
        involucrados:               form.involucrados.length ? form.involucrados : null,
        tipo_lesion:                form.lesion_na ? null : (form.tipo_lesion     || null),
        parte_cuerpo:               form.lesion_na ? null : (form.parte_cuerpo    || null),
        atencion_medica:            form.lesion_na ? false : (form.atencion_medica || false),
        accidente_itinere:          form.lesion_na ? false : (form.accidente_itinere || false),
        foto_1: fotoPaths[0] || null,
        foto_2: fotoPaths[1] || null,
        foto_3: fotoPaths[2] || null,
        foto_4: fotoPaths[3] || null,
        foto_5: fotoPaths[4] || null,
        foto_6: fotoPaths[5] || null,
      };

      if (isNew) {
        const year = new Date().getFullYear();
        const { numero: _numero, ...payloadSinNumero } = payload;
        const { data, error } = await insertIncidenteConNumeroUnico({
          year,
          buildNumero: (seq) => `INC-${year}-${String(seq).padStart(3, '0')}`,
          buildPayload: (numero) => ({ ...payloadSinNumero, numero, estado: 'abierto', paso_actual: advance ? 2 : 1 }),
        });
        if (error) throw error;
        showToast('Incidente creado correctamente');
        navigate(`/sgi/incidentes/${data.id}`, { replace: true });
      } else {
        // No pisar `estado` (podría reabrir un incidente cerrado) ni retroceder
        // `paso_actual` con el estado local, que puede estar desactualizado si
        // otro usuario avanzó el incidente mientras esta pantalla estaba abierta.
        const { error } = await updateIncidente(id, {
          ...payload,
          ...(advance ? { paso_actual: Math.max(pasoActual, 2) } : {}),
        });
        if (error) throw error;
        if (advance) { setPasoActual(p => Math.max(p, 2)); setCurrentStep(2); }
        showToast(advance ? 'Paso 1 completado' : 'Guardado correctamente');
      }
    } catch (err) {
      console.error(err);
      showToast('Error al guardar el incidente', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Save Paso 2: Evidencias ── */
  const handleSavePaso2 = async (advance = false) => {
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await updateIncidente(id, advance ? { paso_actual: Math.max(pasoActual, 3) } : {});
      if (error) throw error;
      if (advance) { setPasoActual(p => Math.max(p, 3)); setCurrentStep(3); }
      showToast(advance ? 'Paso 2 completado' : 'Evidencias guardadas');
    } catch (err) {
      console.error(err);
      showToast('Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Save Paso 3: Designar Equipo ── */
  const handleSavePaso3 = async (advance = false) => {
    if (!step2.responsable_analisis_id) { showToast('Seleccioná un responsable de análisis', 'error'); return; }
    setSaving(true);
    try {
      const { error } = await updateIncidente(id, {
        responsable_analisis_id:  step2.responsable_analisis_id,
        participantes_analisis:   JSON.stringify(step2.participantes),
        ...(advance ? { paso_actual: Math.max(pasoActual, 4) } : {}),
      });
      if (error) throw error;
      if (advance) { setPasoActual(p => Math.max(p, 4)); setCurrentStep(4); }
      showToast(advance ? 'Paso 3 completado' : 'Equipo guardado');
    } catch (err) {
      console.error(err);
      showToast('Error al guardar el equipo', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Save Paso 4: Análisis de Causa Raíz ── */
  const handleSavePaso4 = async (advance = false, tecnicaEfectiva = step3.tecnica) => {
    if (!id) return;
    setSaving(true);
    try {
      // Subir adjunto pendiente si es un File
      let adjuntoPath = step3.adjunto;
      if (step3.adjunto instanceof File) {
        const ext  = step3.adjunto.name.split('.').pop();
        const path = `incidentes/${id}/acr-${Date.now()}.${ext}`;
        const { error: upErr } = await uploadIncAdjunto(path, step3.adjunto);
        if (!upErr) {
          adjuntoPath = path;
          setStep3(s => ({ ...s, adjunto: path }));
        }
      }

      const { error } = await updateIncidente(id, {
        acr_tecnica:           tecnicaEfectiva,
        acr_porques:           step3.porques,
        acr_causa_raiz:        step3.causa_raiz || null,
        acr_sistemico_causas:  step3.sistemico_causas,
        acr_adjunto:           adjuntoPath || null,
        ...(advance ? { paso_actual: Math.max(pasoActual, 5) } : {}),
      });
      if (error) throw error;
      if (advance) { setPasoActual(p => Math.max(p, 5)); setCurrentStep(5); }
      showToast(advance ? 'Paso 4 completado' : 'Análisis guardado');
    } catch (err) {
      console.error(err);
      showToast('Error al guardar el análisis', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Save Paso 5: Plan de Trabajo (responsable_verif + avanzar) ── */
  const handleSavePaso5 = async (advance = false) => {
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await updateIncidente(id, {
        responsable_verif:    form.responsable_verif,
        lecciones_aprendidas: form.lecciones_aprendidas || null,
        ...(advance ? { paso_actual: Math.max(pasoActual, 6) } : {}),
      });
      if (error) throw error;
      if (advance) { setPasoActual(p => Math.max(p, 6)); setCurrentStep(6); }
      showToast(advance ? 'Paso 5 completado' : 'Plan de trabajo guardado');
    } catch (err) {
      console.error(err);
      showToast('Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Save verificación de eficacia (paso 6) ── */
  const setVerif = (accionId, patch) =>
    setAccionesVerif(prev => ({ ...prev, [accionId]: { ...prev[accionId], ...patch } }));

  const handleSaveVerif = async (accionId) => {
    const v = accionesVerif[accionId];
    if (!v) return;
    setVerif(accionId, { saving: true });
    try {
      const newUrls = [];
      for (const file of (v.files || []).slice(0, 3 - (v.adjuntos || []).length)) {
        const ext = file.name.split('.').pop();
        const path = `verif/${accionId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await uploadIncAdjunto(path, file);
        if (!error) newUrls.push(path);
      }
      const allAdj = [...(v.adjuntos || []), ...newUrls].slice(0, 3);
      await updateVerifAccion(accionId, {
        verif_eficaz:    v.eficaz,
        verif_fecha:     v.fecha || null,
        verif_detalle:   v.detalle || null,
        verif_adjunto_1: allAdj[0] || null,
        verif_adjunto_2: allAdj[1] || null,
        verif_adjunto_3: allAdj[2] || null,
      });
      setVerif(accionId, { adjuntos: allAdj, files: [], saving: false });

      if (v.eficaz === false) {
        // Buscar si ya existe una rectificativa para este incidente
        // Buscar rectificativas que tengan como origen esta acción específica
        const { data: existentes } = await fetchAccionesRectificativas(accionId);

        const rectifEficaz   = (existentes || []).some(r => r.verif_eficaz === true);
        const rectifPendiente = (existentes || []).some(r => r.verif_eficaz !== true);

        if (rectifEficaz) {
          // Ya hay una rectificativa eficaz para esta acción — guardar sin crear otra
          showToast('Verificación guardada. La rectificativa previa fue eficaz.', 'success');
        } else if (rectifPendiente) {
          // Ya hay una rectificativa en curso para esta acción — no crear otra
          showToast('Ya existe una acción rectificativa en curso para esta acción.', 'warning');
        } else {
          // No hay rectificativas — crear una nueva
          await insertAccionConCodigoUnico({
            incidenteId: id,
            buildCodigo: (seq) => `ACC-${String(seq).padStart(4, '0')}`,
            buildPayload: (codigo) => ({
              incidente_id:      id,
              codigo,
              descripcion:       `[RECTIFICATIVA] ${v.detalle || 'Acción no fue eficaz — requiere nueva acción correctiva.'}`,
              responsable_id:    rectifForm.responsable_id || null,
              fecha_vencimiento: rectifForm.fecha_vencimiento || null,
              avance:            0,
              estado:            'pendiente',
              tipo:              'rectificativa',
              parent_accion_id:  accionId,
            }),
          });
          setRectifForm({ responsable_id: '', fecha_vencimiento: '' });
          await updateIncidente(id, { paso_actual: 5 });
          setPasoActual(5);
          setCurrentStep(5);
          await loadAcciones();
          showToast('Acción no eficaz: se creó una acción rectificativa y se regresó al Paso 5', 'error');
        }
      } else {
        showToast('Verificación guardada', 'success');
      }
    } catch {
      setVerif(accionId, { saving: false });
    }
  };

  /* ── Advance generic ── */
  const handleAdvanceStep = async (nextStep) => {
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await updateIncidente(id, { paso_actual: nextStep });
      if (error) throw error;
      setPasoActual(nextStep);
      setCurrentStep(nextStep);
      showToast(`Paso ${nextStep - 1} completado`);
    } catch (err) {
      showToast('Error al avanzar el paso', 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Render Step 5: Plan de Trabajo ── */
  const renderStep5 = () => (
    <>
      <div className="ncd-form-section">
        <p className="ncd-section-title">Acciones del Plan de Trabajo</p>
        {accionesLoading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            <Loader2 size={24} style={{ animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : (
          <div className="ncd-acciones-list">
            {acciones.length === 0 && (
              <div className="ncd-acciones-empty">
                <p>No hay acciones registradas aún</p>
                <span>Agregá la primera acción con el botón de abajo</span>
              </div>
            )}
            {acciones.map(a => {
              const pct = a.avance || 0;
              const estadoColor = { pendiente: '#F59E0B', en_proceso: '#3B82F6', cerrada: '#10B981' }[a.estado] || '#9ca3af';
              const diasRestantes = (() => {
                if (a.estado === 'cerrada' || !a.fecha_vencimiento) return null;
                const hoy = new Date(); hoy.setHours(0,0,0,0);
                const vence = new Date(a.fecha_vencimiento); vence.setHours(0,0,0,0);
                return Math.ceil((vence - hoy) / (1000 * 60 * 60 * 24));
              })();
              return (
                <div key={a.id} className="ncd-accion-card" onClick={() => { setEditingAccion(a); setAccionForm({ descripcion: a.descripcion, responsable_id: a.responsable_id || '', fecha_vencimiento: a.fecha_vencimiento || '', avance: a.avance || 0 }); setShowAccionModal(true); }}>
                  <div className="ncd-accion-card-header">
                    <span className="ncd-accion-codigo">{a.codigo}</span>
                    {a.tipo === 'rectificativa' && <span className="ncd-accion-badge-rectif">RECTIFICATIVA</span>}
                    <span className="ncd-accion-estado" style={{ background: estadoColor + '20', color: estadoColor }}>{a.estado?.replace('_', ' ')}</span>
                    {a.tipo === 'rectificativa' && a.parent_accion_id && (() => {
                      const padre = acciones.find(x => x.id === a.parent_accion_id);
                      return padre ? <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4 }}>↳ de <strong>{padre.codigo}</strong></span> : null;
                    })()}
                    {diasRestantes !== null && (
                      <span className={`ncd-accion-dias${diasRestantes < 0 ? ' vencida' : diasRestantes === 0 ? ' hoy' : diasRestantes <= 7 ? ' urgente' : ' normal'}`}>
                        {diasRestantes < 0 ? `Vencida hace ${Math.abs(diasRestantes)} día${Math.abs(diasRestantes) !== 1 ? 's' : ''}` : diasRestantes === 0 ? 'Vence hoy' : `${diasRestantes} día${diasRestantes !== 1 ? 's' : ''} restante${diasRestantes !== 1 ? 's' : ''}`}
                      </span>
                    )}
                    {a.tipo !== 'rectificativa' && (isAdmin || user?.id === form.emisor_id || user?.id === step2.responsable_analisis_id) && (
                      <button className="ncd-accion-delete" title="Eliminar acción" onClick={async e => {
                        e.stopPropagation();
                        if (!(await confirm({ message: `¿Eliminar ${a.codigo}? Esta operación no se puede deshacer.`, destructive: true }))) return;
                        const { error } = await deleteAccion(a.id);
                        if (error) { showToast('Error al eliminar la acción', 'error'); return; }
                        loadAcciones();
                      }}><X size={14} /></button>
                    )}
                  </div>
                  <p className="ncd-accion-desc">{a.descripcion}</p>
                  <div className="ncd-accion-card-footer">
                    <span className="ncd-accion-meta">{a.responsable?.full_name || '—'}</span>
                    {a.fecha_vencimiento && <span className="ncd-accion-meta">Vence: {formatFecha(a.fecha_vencimiento, {})}</span>}
                    <div className="ncd-accion-progress-wrap">
                      <div className="ncd-accion-progress-bar">
                        <div className="ncd-accion-progress-fill" style={{ width: `${pct}%`, background: pct === 100 ? '#10B981' : 'var(--primary-color)' }} />
                      </div>
                      <span className="ncd-accion-pct">{pct}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <button type="button" className="ncd-step2-add-btn" style={{ marginTop: 12 }}
          onClick={() => { setEditingAccion(null); setAccionForm({ descripcion: '', responsable_id: '', fecha_vencimiento: '', avance: 0 }); setShowAccionModal(true); }}>
          + Nueva acción
        </button>
      </div>

      <div className="ncd-form-section">
        <p className="ncd-section-title">Lecciones Aprendidas</p>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
          Documentá los aprendizajes clave derivados de este incidente para prevenir recurrencias.
        </p>
        <textarea
          className="incd-textarea"
          rows={4}
          placeholder="Describí qué se aprendió, qué cambios se implementarán y cómo se difundirán..."
          value={form.lecciones_aprendidas}
          onChange={e => setForm(f => ({ ...f, lecciones_aprendidas: e.target.value }))}
        />
      </div>

      <div className="ncd-form-section">
        <p className="ncd-section-title">Responsable de Verificar la Eficacia</p>
        {seleccionarVerif === null && (
          <div className="ncd-verif-pregunta">
            <p className="ncd-verif-pregunta-texto">¿Deseás asignar responsable(s) de verificación?</p>
            <p className="ncd-verif-pregunta-hint">Si no lo hacés, el/la Responsable de Calidad llevará a cabo esta verificación.</p>
            <div className="ncd-verif-pregunta-btns">
              <button type="button" className="ncd-verif-btn-si" onClick={() => setSeleccionarVerif(true)}>Sí, quiero asignar</button>
              <button type="button" className="ncd-verif-btn-no" onClick={() => { setSeleccionarVerif(false); setForm(f => ({ ...f, responsable_verif: [] })); }}>No, dejar al Responsable de Calidad</button>
            </div>
          </div>
        )}
        {seleccionarVerif === false && (() => {
          const responsablesCalidad = profiles.filter(p => p.job_title === 'Responsable de Calidad');
          return (
            <div className="ncd-verif-calidad">
              <p className="ncd-verif-calidad-texto">La verificación de eficacia quedará a cargo de <strong>{responsablesCalidad.length > 0 ? responsablesCalidad.map(p => p.full_name).join(', ') : 'el/la Responsable de Calidad'}</strong>.</p>
              <button type="button" className="ncd-verif-cambiar" onClick={() => setSeleccionarVerif(null)}>Cambiar respuesta</button>
            </div>
          );
        })()}
        {seleccionarVerif === true && (
          <>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>El auditor, emisor, responsables del proceso, responsable de análisis y participantes del equipo no pueden ser seleccionados.</p>
            <div className="ncd-form-group" style={{ maxWidth: 400 }}>
              <button type="button" className="ncd-multi-person-btn" onClick={() => setRectifPicker('verif')}>
                {(form.responsable_verif || []).length === 0 ? (
                  <span className="ncd-multi-person-placeholder"><User size={14} /> — Seleccionar —</span>
                ) : (
                  <div className="ncd-multi-person-tags">
                    {profiles.filter(p => (form.responsable_verif || []).includes(p.id)).map(p => (
                      <span key={p.id} className="ncd-multi-person-tag">{p.full_name}</span>
                    ))}
                  </div>
                )}
              </button>
            </div>
            <button type="button" className="ncd-verif-cambiar" style={{ marginTop: 8 }} onClick={() => { setSeleccionarVerif(null); setForm(f => ({ ...f, responsable_verif: [] })); }}>Cambiar respuesta</button>
          </>
        )}
      </div>

      <div className="incd-step-actions">
        <button type="button" className="incd-btn-secondary" onClick={() => setCurrentStep(4)} disabled={saving}>
          ← Paso anterior
        </button>
        <button type="button" className="incd-btn-secondary" onClick={() => handleSavePaso5(false)} disabled={saving}>
          {saving ? <Loader2 size={14} className="incd-spin" /> : null} Guardar borrador
        </button>
        <button type="button" className="incd-btn-primary" onClick={() => handleSavePaso5(true)} disabled={saving || acciones.length === 0 || seleccionarVerif === null}>
          <Check size={14} /> Siguiente paso
        </button>
      </div>

      {rectifPicker === 'verif' && (
        <PersonPickerModal
          profiles={profiles.filter(p => !form.responsable_verif.includes(p.id))}
          title="Agregar Verificador"
          multi
          selectedIds={form.responsable_verif}
          onSelect={ids => setForm(f => ({ ...f, responsable_verif: ids }))}
          onClose={() => setRectifPicker(null)}
        />
      )}
    </>
  );

  /* ── Render Step 6: Verificar la Eficacia ── */
  const renderStep6 = () => {
    if (accionesLoading) return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
        <Loader2 size={24} style={{ animation: 'spin 0.7s linear infinite', color: 'var(--text-muted)' }} />
      </div>
    );
    if (acciones.length === 0) return (
      <div className="ncd-form-section">
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No hay acciones registradas en el Plan de Trabajo.</p>
      </div>
    );
    const verifResponsables = profiles.filter(p => (form.responsable_verif || []).includes(p.id));
    return (
      <div className="ncd-form-section" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {!canVerif && (
          <div className="ncd-verif-locked">
            <div className="ncd-verif-locked-icon"><User size={20} /></div>
            <div className="ncd-verif-locked-body">
              <span className="ncd-verif-locked-title">Verificación restringida</span>
              <span className="ncd-verif-locked-desc">
                {verifResponsables.length > 0
                  ? <>La verificación de eficacia está a cargo de: <strong>{verifResponsables.map(p => p.full_name).join(', ')}</strong></>
                  : 'No hay responsables de verificación asignados. Editá el Paso 5 para asignarlos.'}
              </span>
            </div>
          </div>
        )}
        {acciones.map(a => {
          const v = accionesVerif[a.id] || { eficaz: null, fecha: '', detalle: '', adjuntos: [], files: [], saving: false };
          const totalAdj = (v.adjuntos?.length || 0) + (v.files?.length || 0);
          const estadoColor = { pendiente: '#F59E0B', en_proceso: '#3B82F6', cerrada: '#10B981' }[a.estado] || '#9ca3af';
          const accionPadre = a.parent_accion_id ? acciones.find(x => x.id === a.parent_accion_id) : null;
          return (
            <div key={a.id} className="ncd-step5-accion-card">
              <div className="ncd-step5-accion-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{a.codigo}</span>
                  {a.tipo === 'rectificativa' && <span style={{ background: 'var(--destructive-bg)', color: 'var(--destructive)', borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>RECTIFICATIVA</span>}
                  <span style={{ background: estadoColor + '20', color: estadoColor, borderRadius: 4, padding: '2px 10px', fontSize: 11, fontWeight: 600 }}>{a.estado?.replace('_', ' ')}</span>
                  {accionPadre && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      ↳ originada por <strong>{accionPadre.codigo}</strong>
                    </span>
                  )}
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Vence: {a.fecha_vencimiento ? formatFecha(a.fecha_vencimiento, {}) : '—'}</span>
              </div>
              <div className="ncd-step5-accion-body">
                <div className="ncd-step5-col-left">
                  <p style={{ fontSize: 13, color: 'var(--text-main)', marginBottom: 10 }}>{a.descripcion}</p>
                  <div style={{ display: 'flex', gap: 20, marginBottom: 10 }}>
                    <div><span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Responsable </span><span style={{ fontSize: 12 }}>{a.responsable?.full_name || '—'}</span></div>
                    <div><span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Avance </span><span style={{ fontSize: 12, fontWeight: 700, color: a.avance === 100 ? '#10B981' : 'var(--text-main)' }}>{a.avance || 0}%</span></div>
                  </div>
                  <div className="ncd-accion-progress-bar" style={{ marginBottom: 12 }}>
                    <div className="ncd-accion-progress-fill" style={{ width: `${a.avance || 0}%`, background: a.avance === 100 ? '#10B981' : 'var(--primary-color)' }} />
                  </div>
                  <IncStep6Hitos accionId={a.id} />
                </div>
                <div className="ncd-step5-col-right">
                  {!canVerif && v.eficaz !== null && v.eficaz !== undefined ? (
                    <div className="ncd-step5-verif-readonly">
                      <span className="ncd-step5-verif-readonly-label">Resultado</span>
                      <span className={`ncd-step5-verif-readonly-result${v.eficaz ? ' si' : ' no'}`}>{v.eficaz ? '✓ Eficaz' : '✗ No eficaz'}</span>
                      {v.fecha && <span className="ncd-step5-verif-readonly-meta">Fecha: {formatFecha(v.fecha, {})}</span>}
                      {v.detalle && <span className="ncd-step5-verif-readonly-meta">{v.detalle}</span>}
                    </div>
                  ) : !canVerif ? (
                    <div className="ncd-step5-verif-readonly ncd-step5-verif-readonly--pending">
                      <span className="ncd-step5-verif-readonly-label">Pendiente de verificación</span>
                    </div>
                  ) : null}
                  {canVerif && (
                    <div className="ncd-step5-verif-block">
                      <div className="ncd-step5-header"><span className="ncd-step5-header-title">Verificación de Eficacia</span></div>
                      <div className="ncd-step5-eficaz-row">
                        <span className="ncd-step5-eficaz-label">¿Fué eficaz?</span>
                        <label className="ncd-step5-radio"><input type="radio" name={`eficaz-${a.id}`} checked={v.eficaz === true} onChange={() => setVerif(a.id, { eficaz: true })} /> Sí</label>
                        <label className="ncd-step5-radio"><input type="radio" name={`eficaz-${a.id}`} checked={v.eficaz === false} onChange={() => setVerif(a.id, { eficaz: false })} /> No</label>
                      </div>
                      <div className="ncd-step5-detalle">
                        <label className="ncd-step5-detalle-label">Fecha de evaluación:
                          <input type="date" className="ncd-step5-fecha" style={{ marginLeft: 8 }} value={v.fecha} onChange={e => setVerif(a.id, { fecha: e.target.value })} />
                        </label>
                        <label className="ncd-step5-detalle-label" style={{ marginTop: 10 }}>Detalle:</label>
                        <textarea rows={3} placeholder="Indique las causas que justifican la decisión..." value={v.detalle} onChange={e => setVerif(a.id, { detalle: e.target.value })} />
                      </div>
                      <div className="ncd-step5-adjuntos">
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {(v.adjuntos || []).map((path, i) => {
                            const name = decodeURIComponent(path.split('/').pop().replace(/^\d+-[a-z0-9]+\./, ''));
                            return (
                              <span key={i} className="ncd-hito-file-chip">
                                <FileText size={11} />
                                {name.length > 20 ? name.slice(0, 18) + '…' : name}
                                <button onClick={() => {
                                  const updated = v.adjuntos.filter((_, j) => j !== i);
                                  setVerif(a.id, { adjuntos: updated });
                                  updateVerifAccion(a.id, { verif_adjunto_1: updated[0] || null, verif_adjunto_2: updated[1] || null, verif_adjunto_3: updated[2] || null });
                                }}><X size={10} /></button>
                              </span>
                            );
                          })}
                          {(v.files || []).map((f, i) => (
                            <span key={i} className="ncd-hito-file-chip"><FileText size={11} />{f.name.length > 20 ? f.name.slice(0, 18) + '…' : f.name}<button onClick={() => setVerif(a.id, { files: v.files.filter((_, j) => j !== i) })}><X size={10} /></button></span>
                          ))}
                          {totalAdj < 3 && (
                            <>
                              <input ref={el => step6FileRefs.current[a.id] = el} type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" style={{ display: 'none' }}
                                onChange={e => { const sel = Array.from(e.target.files || []).slice(0, 3 - totalAdj); setVerif(a.id, { files: [...(v.files || []), ...sel] }); e.target.value = ''; }} />
                              <button className="ncd-adjunto-pick-btn" onClick={() => step6FileRefs.current[a.id]?.click()}>
                                <Paperclip size={12} /> Adjuntar
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="ncd-step5-footer">
                        <button className="ncd-btn-primary"
                          onClick={() => { if (v.eficaz === false) setConfirmRectif(a.id); else handleSaveVerif(a.id); }}
                          disabled={v.saving || v.eficaz === null}>
                          {v.saving ? <Loader2 size={13} style={{ animation: 'spin 0.7s linear infinite' }} /> : <Check size={13} />}
                          Guardar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Botón de cierre del incidente */}
        {(() => {
          const accionesNormales = acciones.filter(a => a.tipo !== 'rectificativa');

          // Pendientes = acciones normales sin verificación guardada aún
          const accionesPendientes = accionesNormales.filter(a => {
            const v = accionesVerif[a.id];
            return v?.eficaz === null || v?.eficaz === undefined;
          });
          const todasResueltas = accionesNormales.length > 0 && accionesPendientes.length === 0;

          return (
            <div style={{ marginTop: 28, padding: '16px 20px', background: todasResueltas ? 'var(--success-bg)' : 'var(--bg-card)', border: `1px solid ${todasResueltas ? 'var(--success-border)' : 'var(--border-color)'}`, borderRadius: 10 }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: todasResueltas ? 'var(--success)' : 'var(--text-main)', marginBottom: todasResueltas ? 12 : 6 }}>
                {todasResueltas ? '✓ Todas las acciones han sido verificadas y resueltas.' : 'Acciones pendientes de verificación:'}
              </p>
              {!todasResueltas && (
                <ul style={{ margin: '4px 0 0 0', padding: '0 0 0 18px', fontSize: 12, color: 'var(--text-muted)' }}>
                  {accionesPendientes.map(a => (
                    <li key={a.id}>{a.codigo} — {a.descripcion?.slice(0, 60)}{a.descripcion?.length > 60 ? '…' : ''}</li>
                  ))}
                </ul>
              )}
              {todasResueltas && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  {incEstado === 'cerrado' ? (
                    <button className="ncd-btn-secondary"
                      onClick={async () => {
                        if (!(await confirm({ message: '¿Reabrir este incidente?', destructive: false }))) return;
                        await updateIncidente(id, { estado: 'abierto' });
                        setIncEstado('abierto');
                        showToast('Incidente reabierto', 'success');
                      }}>
                      Reabrir incidente
                    </button>
                  ) : (
                    <button className="ncd-btn-primary" style={{ background: '#16a34a', padding: '10px 24px', fontSize: 14, gap: 8 }}
                      onClick={async () => {
                        if (!(await confirm({ message: '¿Cerrar definitivamente este incidente? Esta acción no se puede deshacer.', destructive: true }))) return;
                        await updateIncidente(id, { estado: 'cerrado', paso_actual: 6 });
                        setIncEstado('cerrado');
                        showToast('Incidente cerrado correctamente', 'success');
                        setTimeout(() => navigate(-1), 1500);
                      }}>
                      <Check size={15} /> Cerrar Incidente
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Modal de confirmación rectificativa */}
        {confirmRectif && (
          <div className="ncd-picker-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setConfirmRectif(null); }}>
            <div className="ncd-accion-modal" style={{ maxWidth: 420 }}>
              <div className="ncd-accion-modal-header">
                <h4>Acción No Eficaz</h4>
                <button className="ncd-picker-close" onClick={() => setConfirmRectif(null)}><X size={16} /></button>
              </div>
              <div className="ncd-accion-modal-body" style={{ padding: '16px 20px', flexDirection: 'column', gap: 12 }}>
                <p style={{ fontSize: 13, color: 'var(--text-main)' }}>Se creará una acción rectificativa y el incidente volverá al Paso 5. Completá los datos para la nueva acción:</p>
                <div className="ncd-form-group">
                  <label>Responsable de la acción rectificativa</label>
                  <button type="button" className="ncd-person-picker-btn" onClick={() => setRectifPicker('rectif')}>
                    {rectifForm.responsable_id ? profiles.find(p => p.id === rectifForm.responsable_id)?.full_name || 'Seleccionar' : 'Seleccionar responsable'}
                  </button>
                </div>
                <div className="ncd-form-group">
                  <label>Fecha de vencimiento</label>
                  <input type="date" value={rectifForm.fecha_vencimiento} onChange={e => setRectifForm(f => ({ ...f, fecha_vencimiento: e.target.value }))} />
                </div>
              </div>
              <div className="ncd-accion-modal-footer">
                <button className="ncd-btn-secondary" onClick={() => setConfirmRectif(null)}>Cancelar</button>
                <button className="ncd-btn-primary" onClick={() => { handleSaveVerif(confirmRectif); setConfirmRectif(null); }}>Confirmar y crear acción</button>
              </div>
            </div>
            {rectifPicker === 'rectif' && (
              <PersonPickerModal profiles={profiles} title="Seleccionar Responsable"
                onSelect={p => { setRectifForm(f => ({ ...f, responsable_id: p.id })); setRectifPicker(null); }}
                onClose={() => setRectifPicker(null)} />
            )}
          </div>
        )}
      </div>
    );
  };

  if (accessDenied) {
    return (
      <AccessDeniedModal
        entityLabel="este incidente"
        onClose={() => navigate('/sgi', { replace: true })}
      />
    );
  }

  if (loading) {
    return (
      <div className="incd-container">
        <div className="incd-loading"><Loader2 size={28} className="incd-spin" /><span>Cargando incidente...</span></div>
      </div>
    );
  }

  const step = STEPS.find(s => s.num === currentStep);

  return (
    <div className="incd-container">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {showPDF && <IncidenteInformePDF incidenteId={id} onClose={() => setShowPDF(false)} />}
      {showAccionModal && (
        <IncAccionModal
          editingAccion={editingAccion}
          accionForm={accionForm}
          setAccionForm={setAccionForm}
          profiles={profiles}
          accionPicker={accionPicker}
          setAccionPicker={setAccionPicker}
          onClose={() => { setShowAccionModal(false); loadAcciones(); }}
          onSaved={() => { setShowAccionModal(false); loadAcciones(); }}
          onHitoSaved={() => loadAcciones()}
          incidenteId={id}
          incidenteNumero={form.numero}
          isAdmin={isAdmin}
          currentUserId={user?.id}
        />
      )}

      {/* Header */}
      <div className="incd-page-header">
        <button className="incd-back-btn" onClick={() => navigate('/sgi/incidentes')}>
          <ArrowLeft size={15} /> Volver
        </button>
        <h2 className="incd-page-title">{isNew ? 'Nuevo Incidente' : form.numero || 'Incidente'}</h2>
        {!isNew && form.clasificacion && clasifColor && (
          <span className="incd-tipo-badge" style={{ background: `rgba(${clasifColor.rgb},0.12)`, color: clasifColor.color }}>
            {form.clasificacion}
          </span>
        )}
        {!isNew && form.tipo_incidente && (
          <span className="incd-clasif-badge">{form.tipo_incidente}</span>
        )}
        {!isNew && (
          <span style={{
            padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
            background: incEstado === 'cerrado' ? 'var(--success-bg)' : 'var(--warning-bg)',
            color: incEstado === 'cerrado' ? 'var(--success)' : 'var(--warning)',
          }}>
            {incEstado === 'cerrado' ? 'CERRADO' : 'ABIERTO'}
          </span>
        )}
        {!isNew && incEstado === 'cerrado' && isAdmin && (
          <button className="incd-pdf-btn" style={{ background: 'var(--warning-bg)', color: 'var(--warning)', borderColor: 'var(--warning-border)' }}
            onClick={async () => {
              if (!(await confirm({ message: '¿Reabrir este incidente?', destructive: false }))) return;
              await updateIncidente(id, { estado: 'abierto' });
              setIncEstado('abierto');
              showToast('Incidente reabierto', 'success');
            }}>
            Reabrir
          </button>
        )}
        {!isNew && pasoActual >= 2 && (
          <button className="incd-pdf-btn" onClick={() => setShowPDF(true)}>
            <FileText size={14} /> Exportar PDF
          </button>
        )}
        {!isNew && isSgiWriter && (
          <button type="button" className="incd-delete-btn" onClick={handleEliminarRegistro} disabled={eliminando} title="Eliminar definitivamente">
            <Trash2 size={14} aria-hidden="true" /> {eliminando ? 'Eliminando…' : 'Eliminar'}
          </button>
        )}
      </div>

      <div className="incd-layout">
        {/* Stepper */}
        <div className="incd-stepper-wrapper">
          <button className="incd-stepper-nav" disabled={currentStep === 1} onClick={() => setCurrentStep(s => Math.max(1, s - 1))}>
            <ArrowLeft size={16} />
          </button>
          <Stepper steps={STEPS} currentStep={currentStep} pasoActual={pasoActual} isNew={isNew} sinInvestigacion={sinInvestigacion} onStepClick={setCurrentStep} />
          <button className="incd-stepper-nav" disabled={currentStep === STEPS.length || currentStep >= pasoActual || (sinInvestigacion && currentStep >= 2)} onClick={() => setCurrentStep(s => Math.min(STEPS.length, s + 1))}>
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Step content */}
        <div className="incd-step-card">
          <div className="incd-panel-header">
            <div className="incd-panel-step-badge">{step?.num}</div>
            <div className="incd-panel-header-text">
              <h3>{step?.label}</h3>
              <p>{currentStep === 1 ? 'Completa la información del incidente registrado' : `Paso ${currentStep} de ${STEPS.length} del proceso de gestión`}</p>
            </div>
          </div>
          <div className="incd-step-body">
            {currentStep === 1 && (
              <Step1
                form={form} setForm={setForm}
                profiles={profiles} clientes={clientes} gerencias={gerencias} sitios={sitios}
                pendingFotos={pendingFotos} setPendingFotos={setPendingFotos}
                savedFotos={savedFotos} setSavedFotos={setSavedFotos}
                fotoRef={fotoRef}
                isNew={isNew} isAdmin={isAdmin} saving={saving}
                onSave={() => handleSavePaso1(false)}
                onSaveAndAdvance={() => handleSavePaso1(true)}
                pasoActual={pasoActual} id={id}
              />
            )}
            {currentStep === 2 && (
              <StepEvidencias
                incidenteId={id}
                saving={saving}
                pasoActual={pasoActual}
                clasificacion={form.clasificacion}
                onSave={() => handleSavePaso2(false)}
                onSaveAndAdvance={() => handleSavePaso2(true)}
                onCerrar={async () => {
                  if (!(await confirm({ title: '¿Cerrar incidente?', message: '¿Cerrar este incidente sin continuar la investigación? Esta acción no se puede deshacer.', confirmLabel: 'Cerrar incidente', destructive: true }))) return;
                  setSaving(true);
                  try {
                    const { error } = await updateIncidente(id, { estado: 'cerrado', paso_actual: 6, sin_investigacion: true });
                    if (error) throw error;
                    setSinInvestigacion(true);
                    setIncEstado('cerrado');
                    showToast('Incidente cerrado correctamente', 'success');
                    setTimeout(() => navigate('/sgi/incidentes', { replace: true }), 1200);
                  } catch (err) {
                    console.error(err);
                    showToast('Error al cerrar el incidente', 'error');
                  } finally {
                    setSaving(false);
                  }
                }}
              />
            )}
            {currentStep === 3 && (
              <Step2
                step2={step2} setStep2={setStep2}
                step2Picker={step2Picker} setStep2Picker={setStep2Picker}
                profiles={profiles} saving={saving}
                pasoActual={pasoActual}
                onSave={() => handleSavePaso3(false)}
                onSaveAndAdvance={() => handleSavePaso3(true)}
              />
            )}
            {currentStep === 4 && (
              <Step3
                step3={step3} setStep3={setStep3}
                clasificacion={form.clasificacion}
                saving={saving}
                pasoActual={pasoActual}
                onSave={() => {
                  const esCritico = form.clasificacion === 'Crítica' || form.clasificacion === 'Mayor';
                  handleSavePaso4(false, esCritico ? 'sistemico' : step3.tecnica);
                }}
                onSaveAndAdvance={() => {
                  const esCritico = form.clasificacion === 'Crítica' || form.clasificacion === 'Mayor';
                  handleSavePaso4(true, esCritico ? 'sistemico' : step3.tecnica);
                }}
              />
            )}
            {currentStep === 5 && renderStep5()}
            {currentStep === 6 && renderStep6()}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── IncStep6Hitos ───────────────────────────────────────────────────────────── */
function IncStep6Hitos({ accionId }) {
  const [hitos, setHitos] = useState([]);
  useEffect(() => {
    fetchHitosResumen(accionId).then(({ data }) => setHitos(data || []));
  }, [accionId]);
  if (hitos.length === 0) return <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Sin hitos registrados.</p>;
  return (
    <div>
      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Historial de avance</p>
      {hitos.map((h, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 5, paddingLeft: 8, borderLeft: '2px solid var(--border-color)' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{formatFecha(h.fecha, {})}</span>
          <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 700, whiteSpace: 'nowrap' }}>+{h.porcentaje}%</span>
          <span style={{ fontSize: 11, color: 'var(--text-main)' }}>{h.descripcion}</span>
        </div>
      ))}
    </div>
  );
}

/* ── IncAccionModal ───────────────────────────────────────────────────────────── */
function IncAccionModal({ editingAccion, accionForm, setAccionForm, profiles, accionPicker, setAccionPicker, onClose, onSaved, onHitoSaved, incidenteId, incidenteNumero, isAdmin, currentUserId }) {
  const confirm = useConfirm();
  const { toast: appToast } = useToast();
  const [saving, setSaving]           = useState(false);
  const [hitos, setHitos]             = useState([]);
  const [hitosLoading, setHitosLoading] = useState(false);
  const [hitoForm, setHitoForm]       = useState({ descripcion: '', fecha: hoyISO(), porcentaje: 10 });
  const [hitoFiles, setHitoFiles]     = useState([]);
  const [savingHito, setSavingHito]   = useState(false);
  const hitoFileRef = useRef();

  useEffect(() => {
    if (!editingAccion?.id) return;
    setHitosLoading(true);
    fetchHitos(editingAccion.id)
      .then(({ data }) => { setHitos(data || []); setHitosLoading(false); });
  }, [editingAccion?.id]);

  const avanceCalculado = Math.min(100, hitos.reduce((sum, h) => sum + (h.porcentaje || 0), 0));
  const maxProximoHito  = Math.max(5, 100 - avanceCalculado);

  const v = useRequiredFields([
    { id: 'inc-acc-desc', label: 'Descripción', valid: !!accionForm.descripcion.trim() },
    { id: 'inc-hito-files', label: 'Evidencia del avance', valid: hitoFiles.length > 0, when: !!(editingAccion?.id && hitoForm.descripcion.trim()) },
  ]);

  const handleGuardar = async () => {
    if (!accionForm.descripcion.trim()) return;
    if (editingAccion?.id && hitoForm.descripcion.trim() && hitoFiles.length === 0) return;
    setSaving(true);
    try {
      let accionId = editingAccion?.id;
      if (!accionId) {
        const { data: inserted } = await insertAccionConCodigoUnico({
          incidenteId,
          buildCodigo: (seq) => `ACC-${String(seq).padStart(4, '0')}`,
          buildPayload: (codigo) => ({
            incidente_id: incidenteId,
            codigo,
            descripcion: accionForm.descripcion,
            responsable_id: accionForm.responsable_id || null,
            fecha_vencimiento: accionForm.fecha_vencimiento || null,
            avance: 0,
            estado: 'pendiente',
          }),
        });
        accionId = inserted?.id;
        if (accionForm.responsable_id && incidenteNumero) {
          notificarAccionIncidente({
            userId: accionForm.responsable_id,
            incidenteNumero,
            accionDescripcion: accionForm.descripcion,
            incidenteId,
          });
        }
      }

      // Insertar hito primero para que el avance final sea correcto
      let nuevoHitoPorc = 0;
      if (accionId && hitoForm.descripcion.trim() && hitoFiles.length > 0) {
        const adjuntoUrls = [];
        for (const file of hitoFiles.slice(0, 3)) {
          const ext = file.name.split('.').pop();
          const path = `hitos/${accionId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
          const { error } = await uploadIncAdjunto(path, file);
          if (!error) adjuntoUrls.push(path);
        }
        nuevoHitoPorc = parseInt(Math.min(hitoForm.porcentaje, maxProximoHito), 10);
        await insertHito({
          accion_id: accionId,
          descripcion: hitoForm.descripcion.trim(),
          fecha: hitoForm.fecha,
          porcentaje: nuevoHitoPorc,
          adjunto_1: adjuntoUrls[0] || null,
          adjunto_2: adjuntoUrls[1] || null,
          adjunto_3: adjuntoUrls[2] || null,
        });
        setHitoForm({ descripcion: '', fecha: hoyISO(), porcentaje: 10 });
        setHitoFiles([]);
        onHitoSaved?.();
      }

      if (accionId) {
        // Recalcular avance desde BD para garantizar consistencia
        const { data: todosHitos } = await fetchHitosResumen(accionId);
        const avanceFinal = Math.min(100, (todosHitos || []).reduce((s, h) => s + (h.porcentaje || 0), 0));
        const estado = avanceFinal === 100 ? 'cerrada' : avanceFinal > 0 ? 'en_proceso' : 'pendiente';
        await updateAccion(accionId, {
          descripcion: accionForm.descripcion,
          responsable_id: accionForm.responsable_id || null,
          fecha_vencimiento: accionForm.fecha_vencimiento || null,
          avance: avanceFinal,
          estado,
        });
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHito = async (hitoId) => {
    const canDelete = isAdmin || currentUserId === editingAccion?.responsable_id;
    if (!canDelete) { appToast.warning('No tenés permisos para eliminar este hito.'); return; }
    if (!(await confirm({ message: '¿Eliminar este hito? Esta operación no se puede deshacer.', destructive: true }))) return;
    const { error } = await deleteHito(hitoId);
    if (error) { appToast.error('Error al eliminar el hito.'); return; }
    const { data } = await fetchHitos(editingAccion.id);
    setHitos(data || []);
    onHitoSaved?.();
  };

  return createPortal(
    <div className="ncd-picker-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ncd-accion-modal">
        <div className="ncd-accion-modal-header">
          <h4>{editingAccion ? editingAccion.codigo : 'Nueva Acción'}</h4>
          <button className="ncd-picker-close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className={`ncd-accion-modal-body${editingAccion ? ' ncd-accion-modal-split' : ''}`}>
          <div className="ncd-accion-col-left">
            <div className="ncd-accion-datos">
              <div className="ncd-form-group">
                <label htmlFor="inc-acc-desc">Descripción <span className="incd-required">*</span></label>
                <textarea id="inc-acc-desc" {...v.fieldProps('inc-acc-desc')} rows={2} placeholder="Describí la acción a tomar..." value={accionForm.descripcion} onChange={e => setAccionForm(f => ({ ...f, descripcion: e.target.value }))} />
                <FieldError show={v.isInvalid('inc-acc-desc')}>Describí la acción</FieldError>
              </div>
              <div className="ncd-form-grid cols-2">
                <div className="ncd-form-group">
                  <label>Responsable</label>
                  <button type="button" className="ncd-person-picker-btn" onClick={() => setAccionPicker(true)}>
                    {accionForm.responsable_id ? profiles.find(p => p.id === accionForm.responsable_id)?.full_name || 'Seleccionar' : 'Seleccionar responsable'}
                  </button>
                </div>
                <div className="ncd-form-group">
                  <label>Fecha de vencimiento</label>
                  <input type="date" value={accionForm.fecha_vencimiento} onChange={e => setAccionForm(f => ({ ...f, fecha_vencimiento: e.target.value }))} />
                </div>
              </div>
              {editingAccion && (
                <div className="ncd-accion-avance-display">
                  <div className="ncd-accion-avance-top">
                    <span>Avance total</span>
                    <strong style={{ color: avanceCalculado === 100 ? '#10B981' : 'var(--text-main)' }}>{avanceCalculado}%</strong>
                  </div>
                  <div className="ncd-accion-progress-bar" style={{ height: 6 }}>
                    <div className="ncd-accion-progress-fill" style={{ width: `${avanceCalculado}%`, background: avanceCalculado === 100 ? '#10B981' : 'var(--primary-color)' }} />
                  </div>
                </div>
              )}
            </div>
            {editingAccion && (
              <div className="ncd-accion-avance-block">
                <p className="ncd-section-title" style={{ marginBottom: 4 }}>Registrar avance</p>
                <div className="ncd-form-group">
                  <label>¿Qué se hizo?</label>
                  <textarea rows={2} placeholder="Describí la acción realizada..." value={hitoForm.descripcion} onChange={e => setHitoForm(f => ({ ...f, descripcion: e.target.value }))} />
                </div>
                <div className="ncd-form-grid cols-2">
                  <div className="ncd-form-group">
                    <label>Fecha</label>
                    <input type="date" value={hitoForm.fecha} onChange={e => setHitoForm(f => ({ ...f, fecha: e.target.value }))} />
                  </div>
                  <div className="ncd-form-group">
                    <label>% que aporta: <strong>{Math.min(hitoForm.porcentaje, maxProximoHito)}%</strong> {avanceCalculado >= 100 && <span style={{ color: '#E71D36', fontSize: 11 }}>— acción al 100%</span>}</label>
                    <input type="range" min={5} max={maxProximoHito} step={5} value={Math.min(hitoForm.porcentaje, maxProximoHito)} onChange={e => setHitoForm(f => ({ ...f, porcentaje: Number(e.target.value) }))} className="ncd-avance-slider" disabled={avanceCalculado >= 100} />
                  </div>
                </div>
                <div className="ncd-hito-adjuntos-picker">
                  <input ref={hitoFileRef} type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" style={{ display: 'none' }}
                    onChange={e => { const selected = Array.from(e.target.files || []).slice(0, 3); setHitoFiles(selected); e.target.value = ''; }} />
                  <button type="button" id="inc-hito-files" className="ncd-adjunto-pick-btn" onClick={() => hitoFileRef.current?.click()} disabled={avanceCalculado >= 100}>
                    <Paperclip size={13} />
                    {hitoFiles.length > 0 ? `${hitoFiles.length} archivo${hitoFiles.length > 1 ? 's' : ''} seleccionado${hitoFiles.length > 1 ? 's' : ''}` : 'Adjuntar archivos (máx. 3)'}
                  </button>
                  {hitoFiles.length > 0 && (
                    <div className="ncd-hito-files-preview">
                      {hitoFiles.map((f, i) => (
                        <span key={i} className="ncd-hito-file-chip"><FileText size={11} />{f.name.length > 22 ? f.name.slice(0, 20) + '…' : f.name}<button onClick={() => setHitoFiles(prev => prev.filter((_, j) => j !== i))}><X size={10} /></button></span>
                      ))}
                    </div>
                  )}
                  <FieldError show={!!hitoForm.descripcion.trim() && hitoFiles.length === 0}>
                    Adjuntá la evidencia de tu acción (obligatorio)
                  </FieldError>
                </div>
              </div>
            )}
          </div>
          {editingAccion && (
            <div className="ncd-accion-col-right">
              <p className="ncd-section-title" style={{ marginBottom: 14 }}>
                Historial {hitos.length > 0 && <span style={{ fontWeight: 400, textTransform: 'none', fontSize: 12 }}>— {hitos.length} hito{hitos.length !== 1 ? 's' : ''}</span>}
              </p>
              <div className="ncd-hitos-list">
                {hitosLoading ? (
                  <div style={{ textAlign: 'center', padding: 16 }}><Loader2 size={18} style={{ animation: 'spin 0.7s linear infinite', color: 'var(--text-muted)' }} /></div>
                ) : hitos.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>Aún no hay hitos registrados</p>
                ) : hitos.map(h => (
                  <div key={h.id} className="ncd-hito-item">
                    <div className="ncd-hito-dot" />
                    <div className="ncd-hito-content">
                      <div className="ncd-hito-header">
                        <span className="ncd-hito-fecha">{formatFecha(h.fecha, {})}</span>
                        <span className="ncd-hito-pct">+{h.porcentaje}%</span>
                        <button className="ncd-adjunto-remove" onClick={() => handleDeleteHito(h.id)} title="Eliminar hito"><X size={13} /></button>
                      </div>
                      <p className="ncd-hito-desc">{h.descripcion}</p>
                      {[h.adjunto_1, h.adjunto_2, h.adjunto_3].filter(Boolean).map((path, i) => {
                        const name = decodeURIComponent(path.split('/').pop().replace(/^\d+-[a-z0-9]+\./, ''));
                        return (
                          <button key={i} className="ncd-hito-file-chip" style={{ marginTop: 4 }}
                            onClick={async () => {
                              const { data } = await getSignedUrl(path, 3600);
                              if (data?.signedUrl) window.open(data.signedUrl, '_blank');
                            }}>
                            <FileText size={11} />
                            {name.length > 24 ? name.slice(0, 22) + '…' : name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="ncd-accion-modal-footer">
          <button className="ncd-btn-secondary" onClick={onClose}>Cancelar</button>
          <SubmitButton className="ncd-btn-primary" onClick={handleGuardar}
            missing={v.missing} onMissing={v.revealAll} saving={saving}
            savingLabel={<><Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> Guardando…</>}>
            <Check size={14} />
            {editingAccion ? 'Guardar cambios' : 'Agregar acción'}
          </SubmitButton>
        </div>
      </div>
      {accionPicker && (
        <PersonPickerModal profiles={profiles} title="Seleccionar Responsable"
          onSelect={p => { setAccionForm(f => ({ ...f, responsable_id: p.id })); setAccionPicker(false); }}
          onClose={() => setAccionPicker(false)} />
      )}
    </div>,
    document.getElementById('portal-root')
  );
}

/* ── Step 1 ─────────────────────────────────────────────────────────────────── */
function Step1({ form, setForm, profiles, clientes, gerencias, sitios, pendingFotos, setPendingFotos, savedFotos, setSavedFotos, fotoRef, isNew, isAdmin, saving, onSave, onSaveAndAdvance, pasoActual, id }) {
  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));
  const emisor = profiles.find(p => p.id === form.emisor_id);
  const respSeg = profiles.find(p => p.id === form.responsable_seguimiento_id);

  const [picker, setPicker] = useState(null);
  const [manualInvolucrado, setManualInvolucrado] = useState('');
  const v = useRequiredFields([
    { id: 'inc-descripcion', label: 'Descripción del evento', valid: !!form.descripcion.trim() },
  ]);

  const removeInvolucrado = (i) => setForm(f => ({ ...f, involucrados: f.involucrados.filter((_, idx) => idx !== i) }));
  const addManualInvolucrado = () => {
    const nombre = manualInvolucrado.trim();
    if (!nombre) return;
    setForm(f => ({ ...f, involucrados: [...f.involucrados, { nombre }] }));
    setManualInvolucrado('');
  };
  const getInvolucradoNombre = (inv) => inv.id ? (profiles.find(p => p.id === inv.id)?.full_name || inv.nombre || inv.id) : inv.nombre;
  const [fotoUrls, setFotoUrls] = useState({});

  /* Generar signed URLs para fotos guardadas */
  useEffect(() => {
    if (savedFotos.length === 0) return;
    getSignedUrls(savedFotos, 3600).then(({ data }) => {
      const map = {};
      (data || []).forEach(s => { map[s.path] = s.signedUrl; });
      setFotoUrls(map);
    });
  }, [savedFotos]);

  const handleFotoAdd = (e) => {
    const files = Array.from(e.target.files);
    const total = savedFotos.length + pendingFotos.length;
    const available = MAX_FOTOS - total;
    files.slice(0, available).forEach(file => {
      const preview = URL.createObjectURL(file);
      setPendingFotos(prev => [...prev, { file, preview }]);
    });
    e.target.value = '';
  };

  const removePending = (idx) => {
    setPendingFotos(prev => {
      URL.revokeObjectURL(prev[idx].preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const removeSaved = (path) => setSavedFotos(prev => prev.filter(p => p !== path));

  const totalFotos = savedFotos.length + pendingFotos.length;

  return (
    <div className="incd-step-form">

      {/* Clasificación — primer bloque */}
      <div className="incd-form-section">
        <div className="incd-section-title">Clasificación del incidente</div>
        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Tipo de incidente</label>
            <div className="incd-chip-group">
              {TIPOS_INCIDENTE.map(t => (
                <button key={t} type="button"
                  className={`incd-chip${form.tipo_incidente === t ? ' active' : ''}`}
                  onClick={() => set('tipo_incidente', form.tipo_incidente === t ? '' : t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Clasificación</label>
            <div className="incd-chip-group">
              {CLASIFICACIONES.map(c => (
                <button key={c} type="button"
                  className={`incd-chip incd-chip-clasif${form.clasificacion === c ? ' active' : ''}`}
                  onClick={() => set('clasificacion', form.clasificacion === c ? '' : c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Toggle Alto Potencial — solo para Ninguna / Menor / Relevante */}
          {['Ninguna', 'Menor', 'Relevante'].includes(form.clasificacion) && (
            <div className="incd-form-group">
              <label className="incd-form-label">¿Puede ser considerado de Alto Potencial?</label>
              <div className="incd-toggle-group">
                <button
                  type="button"
                  className={`incd-toggle-btn${form.alto_potencial === true ? ' active' : ''}`}
                  onClick={() => set('alto_potencial', true)}
                >
                  Sí
                </button>
                <button
                  type="button"
                  className={`incd-toggle-btn${form.alto_potencial === false ? ' active' : ''}`}
                  onClick={() => set('alto_potencial', false)}
                >
                  No
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Datos del evento */}
      <div className="incd-form-section">
        <div className="incd-section-title">Datos del evento</div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Número</label>
            <input type="text" className="incd-form-input incd-input-mono" value={form.numero} readOnly />
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Fecha <span className="incd-required">*</span></label>
            <input type="date" className="incd-form-input" value={form.fecha} onChange={e => set('fecha', e.target.value)} />
          </div>
        </div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Hora del evento</label>
            <input type="time" className="incd-form-input" value={form.hora_evento} onChange={e => set('hora_evento', e.target.value)} />
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Lugar / Ubicación</label>
            <input type="text" className="incd-form-input" placeholder="Ej: Planta Norte, Sector 3" value={form.lugar} onChange={e => set('lugar', e.target.value)} />
          </div>
        </div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Gerencia</label>
            <Select value={form.gerencia} onChange={v => set('gerencia', v)} options={GERENCIAS} placeholder="— Seleccionar —" aria-label="Gerencia" />
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Sitio / Sucursal</label>
            <Select value={form.sitio} onChange={v => set('sitio', v)} options={sitios} placeholder="— Seleccionar —" aria-label="Sitio / Sucursal" />
          </div>
        </div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Tarea / Obra / Servicio</label>
            <input type="text" className="incd-form-input" placeholder="Ej: Mantenimiento eléctrico" value={form.tarea_obra_servicio} onChange={e => set('tarea_obra_servicio', e.target.value)} />
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Interno / Vehículo</label>
            <input type="text" className="incd-form-input" placeholder="Ej: Camión interno #12" value={form.interno_vehiculo} onChange={e => set('interno_vehiculo', e.target.value)} />
          </div>
        </div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Cliente</label>
            <Select value={form.cliente_id} onChange={v => set('cliente_id', v)} options={clientes.map(c => ({ value: c.id, label: c.nombre }))} placeholder="— Sin cliente —" clearable aria-label="Cliente" />
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Contrato</label>
            <input type="text" className="incd-form-input" placeholder="Nro. de contrato" value={form.contrato_na ? 'N/A' : form.nro_contrato} readOnly={form.contrato_na} onChange={e => !form.contrato_na && set('nro_contrato', e.target.value)} />
            <label className="incd-check-inline">
              <input type="checkbox" checked={!!form.contrato_na} onChange={e => { set('contrato_na', e.target.checked); if (e.target.checked) set('nro_contrato', ''); }} />
              No aplica
            </label>
          </div>
        </div>
      </div>

      {/* Personas */}
      <div className="incd-form-section">
        <div className="incd-section-title">Personas involucradas</div>

        <div className="incd-form-row">
          <div className="incd-form-group">
            <label className="incd-form-label">Emisor</label>
            <div className="incd-form-readonly">
              {emisor ? <span>{emisor.full_name}{emisor.job_title ? ` · ${emisor.job_title}` : ''}</span> : <span className="incd-text-muted">—</span>}
            </div>
          </div>
          <div className="incd-form-group">
            <label className="incd-form-label">Responsable de seguimiento</label>
            <button type="button" className="incd-person-btn" onClick={() => setPicker('responsable')}>
              <User size={14} />
              {respSeg ? respSeg.full_name : '— Seleccionar —'}
              {respSeg && <span className="incd-person-clear" onClick={e => { e.stopPropagation(); set('responsable_seguimiento_id', ''); }}><X size={12} /></span>}
            </button>
          </div>
        </div>

        <div className="incd-form-row">
          <div className="incd-form-group incd-form-group--full">
            <label className="incd-form-label">
              Involucrado(s)
              {form.involucrados.length > 0 && <span className="incd-form-label-count"> ({form.involucrados.length})</span>}
            </label>
            <div className="incd-involucrados-chips">
              {form.involucrados.map((inv, i) => (
                <span key={i} className="incd-chip incd-chip--sm active incd-chip--person">
                  <User size={11} />
                  {getInvolucradoNombre(inv)}
                  <button type="button" className="incd-chip-remove" onClick={() => removeInvolucrado(i)}><X size={11} /></button>
                </span>
              ))}
              <button type="button" className="incd-involucrado-add-btn" onClick={() => setPicker('involucrados')}>
                <User size={13} /> Agregar de la lista
              </button>
            </div>
            <div className="incd-involucrado-manual-row">
              <input
                type="text"
                className="incd-form-input"
                placeholder="O escribir nombre (externo / no registrado en el sistema)..."
                value={manualInvolucrado}
                onChange={e => setManualInvolucrado(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addManualInvolucrado(); } }}
              />
              <button
                type="button"
                className="incd-btn-secondary incd-involucrado-manual-add"
                onClick={addManualInvolucrado}
                disabled={!manualInvolucrado.trim()}
              >
                Agregar
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Datos del lesionado */}
      <div className="incd-form-section">
        <div className="incd-section-title" style={{ marginBottom: 12 }}>Datos del lesionado</div>

        <label className={`incd-na-banner${!form.lesion_na ? ' active' : ''}`}>
          <input
            type="checkbox"
            checked={!!form.lesion_na}
            onChange={e => {
              set('lesion_na', e.target.checked);
              if (e.target.checked) {
                set('tipo_lesion', '');
                set('parte_cuerpo', []);
                set('atencion_medica', false);
                set('accidente_itinere', false);
              }
            }}
          />
          <span className={`incd-na-option${form.lesion_na ? ' selected' : ''}`}>Sin lesión</span>
          <div className="incd-na-banner-toggle">
            <span className="incd-na-banner-knob" />
          </div>
          <span className={`incd-na-option${!form.lesion_na ? ' selected' : ''}`}>Con lesión</span>
        </label>

        {!form.lesion_na && (
          <>
            <div className="incd-form-row">
              <div className="incd-form-group">
                <label className="incd-form-label">Requirió atención médica</label>
                <label className="incd-check-inline" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={!!form.atencion_medica}
                    onChange={e => set('atencion_medica', e.target.checked)}
                  />
                  Sí, requirió atención médica
                </label>
              </div>
              <div className="incd-form-group">
                <label className="incd-form-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  Accidente in itinere
                  <span className="incd-tooltip-wrap">
                    <HelpCircle size={13} className="incd-tooltip-icon" />
                    <span className="incd-tooltip-box">
                      Accidente ocurrido en el trayecto directo entre el domicilio del trabajador y el lugar de trabajo, o viceversa.
                    </span>
                  </span>
                </label>
                <label className="incd-check-inline" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={!!form.accidente_itinere}
                    onChange={e => set('accidente_itinere', e.target.checked)}
                  />
                  Sí, es accidente in itinere
                </label>
              </div>
            </div>

            <div className="incd-form-row">
              <div className="incd-form-group">
                <label className="incd-form-label">Tipo de lesión</label>
                <Select value={form.tipo_lesion} onChange={v => set('tipo_lesion', v)} options={TIPOS_LESION} placeholder="— Sin lesión / No aplica —" clearable aria-label="Tipo de lesión" />
              </div>
              <div className="incd-form-group">
                <label className="incd-form-label">
                  Parte del cuerpo afectada
                  {form.parte_cuerpo.length > 0 && !form.parte_cuerpo.includes('N/A') && (
                    <span className="incd-form-label-count"> ({form.parte_cuerpo.length})</span>
                  )}
                </label>
                <div className="incd-chip-group incd-chip-group--wrap">
                  <button type="button"
                    className={`incd-chip incd-chip--sm${form.parte_cuerpo.includes('N/A') ? ' active' : ''}`}
                    style={form.parte_cuerpo.includes('N/A') ? { borderColor: '#6B7280', background: 'rgba(107,114,128,0.12)', color: '#6B7280' } : {}}
                    onClick={() => set('parte_cuerpo', form.parte_cuerpo.includes('N/A') ? [] : ['N/A'])}>
                    N/A
                  </button>
                  <span style={{ width: 1, height: 20, background: 'var(--border-color)', alignSelf: 'center', margin: '0 2px' }} />
                  {PARTES_CUERPO.map(p => {
                    const selected = form.parte_cuerpo.includes(p);
                    return (
                      <button key={p} type="button"
                        className={`incd-chip incd-chip--sm${selected ? ' active' : ''}`}
                        onClick={() => {
                          const sinNA = form.parte_cuerpo.filter(x => x !== 'N/A');
                          set('parte_cuerpo', selected ? sinNA.filter(x => x !== p) : [...sinNA, p]);
                        }}>
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Descripción y Fotos — layout 2 columnas */}
      <div className="incd-form-section">
        <div className="incd-section-title">Descripción del evento y registros</div>
        <div className="incd-desc-fotos-row">
          <div className="incd-form-group incd-desc-col">
            <label className="incd-form-label" htmlFor="inc-descripcion">Descripción del evento <span className="incd-required">*</span></label>
            <textarea
              id="inc-descripcion"
              {...v.fieldProps('inc-descripcion')}
              className="incd-form-textarea incd-textarea-tall"
              placeholder="Describí qué ocurrió, cuándo, dónde y cómo..."
              value={form.descripcion}
              onChange={e => set('descripcion', e.target.value)}
            />
            <FieldError show={v.isInvalid('inc-descripcion')}>Describí qué ocurrió</FieldError>
          </div>
          <div className="incd-form-group incd-fotos-col">
            <label className="incd-form-label">Registros fotográficos <span className="incd-fotos-count">({totalFotos}/{MAX_FOTOS})</span></label>
            <div className="incd-fotos-grid">
              {/* Fotos guardadas */}
              {savedFotos.map(path => (
                <div key={path} className="incd-foto-thumb">
                  {fotoUrls[path]
                    ? <img src={fotoUrls[path]} alt="registro" />
                    : <div className="incd-foto-loading"><Loader2 size={16} className="incd-spin" /></div>
                  }
                  <button className="incd-foto-remove" onClick={() => removeSaved(path)} title="Eliminar"><X size={12} /></button>
                </div>
              ))}
              {/* Fotos pendientes */}
              {pendingFotos.map((f, i) => (
                <div key={i} className="incd-foto-thumb incd-foto-pending">
                  <img src={f.preview} alt="nueva foto" />
                  <button className="incd-foto-remove" onClick={() => removePending(i)} title="Quitar"><X size={12} /></button>
                  <span className="incd-foto-pending-label">Por subir</span>
                </div>
              ))}
              {/* Botón agregar */}
              {totalFotos < MAX_FOTOS && (
                <button type="button" className="incd-foto-add" onClick={() => fotoRef.current?.click()}>
                  <Camera size={20} />
                  <span>Agregar</span>
                </button>
              )}
            </div>
            <input ref={fotoRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleFotoAdd} />
          </div>
        </div>
      </div>

      {/* Acciones */}
      <div className="incd-step-actions">
        <button type="button" className="incd-btn-secondary" onClick={v.isValid ? onSave : v.revealAll} disabled={saving}>
          {saving ? <Loader2 size={15} className="incd-spin" /> : null}
          {isNew ? 'Crear Incidente' : 'Guardar borrador'}
        </button>
        <SubmitButton className="incd-btn-primary" onClick={onSaveAndAdvance}
          missing={v.missing} onMissing={v.revealAll} saving={saving}
          savingLabel={<><Loader2 size={15} className="incd-spin" /> Guardando…</>}>
          <Check size={15} />
          Siguiente paso
        </SubmitButton>
      </div>

      {/* Pickers */}
      {picker === 'responsable' && (
        <PersonPickerModal
          profiles={profiles}
          title="Responsable de seguimiento"
          onSelect={p => { set('responsable_seguimiento_id', p.id); setPicker(null); }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'involucrados' && (
        <PersonPickerModal
          profiles={profiles}
          title="Agregar involucrado(s)"
          multi={true}
          selectedIds={form.involucrados.filter(x => x.id).map(x => x.id)}
          onSelect={ids => {
            const manualEntries = form.involucrados.filter(x => !x.id);
            const profileEntries = ids.map(id => ({
              id,
              nombre: profiles.find(p => p.id === id)?.full_name || '',
            }));
            set('involucrados', [...profileEntries, ...manualEntries]);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}

/* ── Step 2: Equipo de Análisis ─────────────────────────────────────────────── */
/* ── Step 3 ─────────────────────────────────────────────────────────────────── */
const TECNICAS_INC = [
  { key: '5_porques',  icon: <HelpCircle size={20} />, title: '5 Por qués',       desc: 'Pregunta "¿Por qué?" de forma sucesiva para llegar a la causa raíz.' },
  { key: 'sistemico',  icon: <GitBranch size={20} />,  title: 'Método Sistémico',  desc: 'Análisis sistémico de factores organizacionales, humanos y técnicos.' },
  { key: 'otra',       icon: <FileText  size={20} />,  title: 'Otra técnica',      desc: 'Describí libremente la técnica de análisis utilizada.' },
];

function Step3({ step3, setStep3, clasificacion, saving, pasoActual, onSave, onSaveAndAdvance, incidenteId }) {
  const esCritico = clasificacion === 'Crítica' || clasificacion === 'Mayor';
  const tecnicaEfectiva = esCritico ? 'sistemico' : step3.tecnica;
  const acrFileRef = useRef(null);
  const [acrFileUrl, setAcrFileUrl] = useState(null);

  useEffect(() => {
    if (!step3.adjunto || step3.adjunto instanceof File) {
      setAcrFileUrl(step3.adjunto instanceof File ? URL.createObjectURL(step3.adjunto) : null);
      return;
    }
    getSignedUrl(step3.adjunto, 3600).then(({ data }) => {
      if (data?.signedUrl) setAcrFileUrl(data.signedUrl);
    });
  }, [step3.adjunto]);

  const acrFileName = step3.adjunto instanceof File
    ? step3.adjunto.name
    : step3.adjunto
      ? decodeURIComponent(step3.adjunto.split('/').pop().replace(/^\d+-/, ''))
      : null;

  return (
    <div className="incd-step-form">
      {/* Técnica */}
      <div className="incd-form-section">
        <p className="incd-section-title">Técnica de Análisis</p>
        {esCritico && (
          <div className="incd-info-banner">
            Por tratarse de un incidente <strong>{clasificacion}</strong>, el método de investigación debe ser el <strong>Método Sistémico</strong>, según la Matriz de Evaluación de Riesgos PG-7.
          </div>
        )}
        <div className="incd-tecnica-grid">
          {TECNICAS_INC.map(t => {
            const locked = esCritico && t.key !== 'sistemico';
            return (
              <div
                key={t.key}
                className={`incd-tecnica-card${tecnicaEfectiva === t.key ? ' active' : ''}${locked ? ' locked' : ''}`}
                onClick={() => !locked && setStep3(s => ({ ...s, tecnica: t.key }))}
              >
                <div className="incd-tecnica-card-icon">{t.icon}</div>
                <span className="incd-tecnica-card-title">{t.title}</span>
                <span className="incd-tecnica-card-desc">{t.desc}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5 Por qués */}
      {tecnicaEfectiva === '5_porques' && (
        <div className="incd-form-section">
          <p className="incd-section-title">Los 5 Por qués</p>
          <div className="incd-porques-list">
            {(step3.porques || ['', '', '', '', '']).map((val, idx) => {
              const filled = (val || '').trim().length > 0;
              return (
                <div key={idx} className={`incd-porque-item${filled ? ' filled' : ''}`}>
                  <div className="incd-porque-num">{idx + 1}</div>
                  <div className="incd-porque-body">
                    <span className="incd-porque-label">¿Por qué {idx + 1}?</span>
                    <textarea
                      rows={2}
                      placeholder={`Escribe la causa ${idx + 1}...`}
                      value={val || ''}
                      onChange={e => {
                        const newPorques = [...step3.porques];
                        newPorques[idx] = e.target.value;
                        setStep3(s => ({ ...s, porques: newPorques }));
                      }}
                      className="incd-textarea"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sistémico */}
      {tecnicaEfectiva === 'sistemico' && (
        <div className="incd-form-section">
          <p className="incd-section-title">Análisis Sistémico — Selección de Causas</p>
          <SistemicoPicker
            value={step3.sistemico_causas || []}
            onChange={causas => setStep3(s => ({ ...s, sistemico_causas: causas }))}
          />
        </div>
      )}

      {/* Causa Raíz */}
      <div className="incd-form-section">
        <p className="incd-section-title">Conclusión</p>
        <div className="incd-causa-raiz-box">
          <label>Causa Raíz Identificada</label>
          <textarea
            rows={3}
            placeholder="Describe la causa raíz detectada como resultado del análisis..."
            value={step3.causa_raiz}
            onChange={e => setStep3(s => ({ ...s, causa_raiz: e.target.value }))}
          />
        </div>

        {/* Adjunto */}
        <div className="incd-acr-adjunto">
          <label className="incd-form-label" style={{ marginTop: 16, display: 'block' }}>
            Adjunto del análisis <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: 12 }}>(informe, planilla, PPT del análisis)</span>
          </label>
          {acrFileName ? (
            <div className="incd-acr-adjunto-file">
              <Paperclip size={14} />
              <button
                type="button"
                className="incd-acr-adjunto-name"
                onClick={() => acrFileUrl && window.open(acrFileUrl, '_blank')}
                title="Abrir adjunto"
              >
                {acrFileName}
              </button>
              <button
                type="button"
                className="incd-acr-adjunto-remove"
                onClick={() => setStep3(s => ({ ...s, adjunto: null }))}
                title="Quitar adjunto"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="incd-acr-adjunto-btn"
              onClick={() => acrFileRef.current?.click()}
            >
              <Upload size={14} />
              Adjuntar archivo
            </button>
          )}
          <input
            ref={acrFileRef}
            type="file"
            style={{ display: 'none' }}
            onChange={e => {
              const file = e.target.files?.[0];
              if (file) setStep3(s => ({ ...s, adjunto: file }));
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Acciones */}
      <div className="incd-step-actions">
        <button type="button" className="incd-btn-secondary" onClick={onSave} disabled={saving}>
          {saving ? <Loader2 size={15} className="incd-spin" /> : null}
          Guardar borrador
        </button>
        {pasoActual <= 4 && (
          <button type="button" className="incd-btn-primary" onClick={onSaveAndAdvance} disabled={saving}>
            {saving ? <Loader2 size={15} className="incd-spin" /> : <Check size={15} />}
            Siguiente paso
          </button>
        )}
      </div>
    </div>
  );
}

function PersonPickerBtn({ selectedId, profiles, onClick }) {
  const selected = profiles.find(p => p.id === selectedId);
  return (
    <button type="button" className="incd-person-btn" onClick={onClick}>
      <User size={14} />
      {selected ? selected.full_name : '— Seleccionar —'}
    </button>
  );
}

function Step2({ step2, setStep2, step2Picker, setStep2Picker, profiles, saving, pasoActual, onSave, onSaveAndAdvance }) {
  const getInitials = (name) => name?.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

  return (
    <div className="incd-step-form">
      {/* Responsable de Análisis */}
      <div className="incd-form-section">
        <p className="incd-section-title">Responsable de Análisis y Seguimiento</p>
        <div className="incd-form-grid cols-2">
          <div className="incd-form-group">
            <label className="incd-form-label">Responsable <span className="incd-required">*</span></label>
            <PersonPickerBtn
              selectedId={step2.responsable_analisis_id}
              profiles={profiles}
              onClick={() => setStep2Picker('responsable')}
            />
          </div>
        </div>
      </div>

      {/* Participantes */}
      <div className="incd-form-section">
        <p className="incd-section-title">Participantes del Análisis</p>
        <div className="incd-step2-participantes">
          <div className="incd-step2-selected">
            {step2.participantes.length === 0 ? (
              <p className="incd-step2-empty">No hay participantes seleccionados</p>
            ) : (
              step2.participantes.map(pid => {
                const p = profiles.find(x => x.id === pid);
                if (!p) return null;
                return (
                  <div key={pid} className="incd-step2-chip">
                    <div className="incd-step2-chip-avatar">
                      {p.avatar_url ? <img src={p.avatar_url} alt={p.full_name} /> : getInitials(p.full_name)}
                    </div>
                    <span className="incd-step2-chip-name">{p.full_name}</span>
                    <button
                      type="button"
                      className="incd-step2-chip-remove"
                      onClick={() => setStep2(s => ({ ...s, participantes: s.participantes.filter(x => x !== pid) }))}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          <button
            type="button"
            className="incd-step2-add-btn"
            onClick={() => setStep2Picker('participante')}
          >
            + Agregar participante
          </button>
        </div>
      </div>

      {/* Acciones */}
      <div className="incd-step-actions">
        <button type="button" className="incd-btn-secondary" onClick={onSave} disabled={saving}>
          {saving ? <Loader2 size={15} className="incd-spin" /> : null}
          Guardar borrador
        </button>
        {pasoActual <= 3 && (
          <button type="button" className="incd-btn-primary" onClick={onSaveAndAdvance} disabled={saving}>
            {saving ? <Loader2 size={15} className="incd-spin" /> : <Check size={15} />}
            Siguiente paso
          </button>
        )}
      </div>

      {/* Pickers */}
      {step2Picker === 'responsable' && (
        <PersonPickerModal
          profiles={profiles}
          title="Seleccionar Responsable"
          onSelect={p => { setStep2(s => ({ ...s, responsable_analisis_id: p.id })); setStep2Picker(null); }}
          onClose={() => setStep2Picker(null)}
        />
      )}
      {step2Picker === 'participante' && (
        <PersonPickerModal
          profiles={profiles.filter(p => !step2.participantes.includes(p.id))}
          title="Agregar Participante"
          onSelect={p => { setStep2(s => ({ ...s, participantes: [...s.participantes, p.id] })); setStep2Picker(null); }}
          onClose={() => setStep2Picker(null)}
        />
      )}
    </div>
  );
}

const CLASIF_OPCIONAL = ['Ninguna', 'Menor'];

/* ── Step 2: Evidencias ─────────────────────────────────────────────────────── */
function StepEvidencias({ incidenteId, saving, pasoActual, clasificacion, onSaveAndAdvance, onSave, onCerrar }) {
  const isOpcional = CLASIF_OPCIONAL.includes(clasificacion);
  const [showPrompt, setShowPrompt] = useState(isOpcional);
  const [counts, setCounts] = useState({ p5: 0, timeline: 0 });
  const totalEvidencias = counts.p5 + counts.timeline;

  return (
    <div className="incd-step-form">
      {showPrompt ? (
        <div className="incd-ev-prompt">
          <div className="incd-ev-prompt-icon">
            <Camera size={32} />
          </div>
          <h4 className="incd-ev-prompt-title">Investigación opcional</h4>
          <p className="incd-ev-prompt-body">
            Para incidentes clasificados como <strong>{clasificacion || 'esta categoría'}</strong>, la investigación completa es opcional.
            <br />¿Cómo querés proceder?
          </p>
          <div className="incd-ev-prompt-actions">
            <button
              type="button"
              className="incd-btn-primary"
              onClick={() => setShowPrompt(false)}
            >
              <Check size={15} /> Continuar con la investigación
            </button>
            <button
              type="button"
              className="incd-btn-secondary incd-btn-cerrar"
              onClick={onCerrar}
              disabled={saving}
            >
              {saving ? <Loader2 size={15} className="incd-spin" /> : null}
              Cerrar incidente sin investigar
            </button>
          </div>
        </div>
      ) : (
        <>
          {isOpcional && (
            <div className="incd-info-banner">
              Las evidencias son <strong>opcionales</strong> para incidentes <strong>{clasificacion}</strong>. Podés omitirlas y continuar al siguiente paso.
            </div>
          )}
          <Cinco5PSection incidenteId={incidenteId} onCountChange={n => setCounts(c => ({ ...c, p5: n }))} />
          <TimelineSection incidenteId={incidenteId} onCountChange={n => setCounts(c => ({ ...c, timeline: n }))} />
          {!isOpcional && totalEvidencias === 0 && (
            <div className="incd-info-banner incd-info-banner--warn">
              Debés cargar al menos una evidencia (5P o cronología) para poder continuar al siguiente paso.
            </div>
          )}
          <div className="incd-step-actions">
            <button type="button" className="incd-btn-secondary" onClick={isOpcional ? onSaveAndAdvance : onSave} disabled={saving}>
              {saving ? <Loader2 size={15} className="incd-spin" /> : null}
              {isOpcional ? 'Omitir y continuar' : 'Guardar borrador'}
            </button>
            <button
              type="button"
              className="incd-btn-primary"
              onClick={onSaveAndAdvance}
              disabled={saving || (!isOpcional && totalEvidencias === 0)}
              title={!isOpcional && totalEvidencias === 0 ? 'Cargá al menos una evidencia para continuar' : undefined}
            >
              {saving ? <Loader2 size={15} className="incd-spin" /> : <Check size={15} />}
              Siguiente paso
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ── 5P Section ─────────────────────────────────────────────────────────────── */
const CATEGORIAS_5P = [
  {
    label: 'Proceso',
    ejemplos: ['Procedimientos operativos', 'Instructivos de trabajo', 'Análisis de riesgos (IPER, IPCR, etc)', 'Cumplimiento de tareas', 'Secuencia del proceso'],
  },
  {
    label: 'Posición',
    ejemplos: ['Ubicación exacta del evento', 'Condiciones del entorno (clima, iluminación)', 'Señalización existente', 'Orden y limpieza del área', 'Condiciones del terreno'],
  },
  {
    label: 'Partes',
    ejemplos: ['Equipos involucrados', 'Herramientas utilizadas', 'Materiales manipulados', 'Estado de los equipos', 'Fallas técnicas'],
  },
  {
    label: 'Personas',
    ejemplos: ['Operador involucrado', 'Supervisores', 'Testigos', 'Nivel de capacitación', 'Conducta observada'],
  },
  {
    label: 'Papel',
    ejemplos: ['Permisos de trabajo, documentos de la tarea', 'Análisis de Trabajo (Petra, ATS, etc)', 'Check list', 'Procedimientos vigentes', 'Registros de capacitación'],
  },
];

function Cinco5PSection({ incidenteId, onCountChange }) {
  const confirm = useConfirm();
  const { toast: appToast } = useToast();
  const { user } = useAuth();
  const [evidencias, setEvidencias]       = useState([]);
  const [loading, setLoading]             = useState(true);
  const [activeCategoria, setActiveCategoria] = useState(null);
  const [saving, setSaving]               = useState(false);
  const [newDesc, setNewDesc]             = useState('');
  const [newFile, setNewFile]             = useState(null);
  const [signedUrls, setSignedUrls]       = useState({});
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    if (!incidenteId) return;
    setLoading(true);
    const { data } = await fetch5P(incidenteId);
    const rows = data || [];
    setEvidencias(rows);
    onCountChange?.(rows.length);
    // Generar signed URLs para adjuntos
    const paths = rows.map(r => r.adjunto_path).filter(Boolean);
    if (paths.length > 0) {
      const { data: signed } = await getSignedUrls(paths, 3600);
      const map = {};
      (signed || []).forEach(s => { map[s.path] = s.signedUrl; });
      setSignedUrls(map);
    }
    setLoading(false);
  }, [incidenteId]);

  useEffect(() => { load(); }, [load]);

  const handleSelectCategoria = (cat) => {
    setActiveCategoria(prev => prev === cat ? null : cat);
    setNewDesc('');
    setNewFile(null);
  };

  const handleAdd = async () => {
    if (!newDesc.trim() && !newFile) return;
    setSaving(true);
    try {
      let adjunto_path = null;
      if (newFile) {
        const ext  = newFile.name.split('.').pop();
        const path = `incidentes/${incidenteId}/5p/${activeCategoria}/${Date.now()}.${ext}`;
        const { error: upErr } = await uploadIncAdjunto(path, newFile);
        if (!upErr) adjunto_path = path;
      }
      await insert5P({
        incidente_id: incidenteId,
        categoria:    activeCategoria,
        descripcion:  newDesc.trim() || null,
        adjunto_path,
        created_by:   user?.id || null,
      });
      setNewDesc('');
      setNewFile(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev) => {
    if (ev.created_by && ev.created_by !== user?.id) {
      appToast.warning('Solo podés eliminar registros que vos mismo creaste.'); return;
    }
    if (!(await confirm({ message: '¿Eliminar este registro? Esta operación no se puede deshacer.', destructive: true }))) return;
    const { error } = await delete5P(ev.id);
    if (!error) setEvidencias(prev => prev.filter(r => r.id !== ev.id));
  };

  const countFor = (label) => evidencias.filter(r => r.categoria === label).length;
  const rowsFor  = (label) => evidencias.filter(r => r.categoria === label);

  const isImage = (path) => path && /\.(jpe?g|png|gif|webp|svg)$/i.test(path);

  return (
    <div className="incd-form-section">
      <div className="incd-section-title">Evidencias 5P</div>

      {/* Selector de categorías */}
      <div className="incd-5p-tabs">
        {CATEGORIAS_5P.map(({ label, ejemplos }) => {
          const count = countFor(label);
          const isActive = activeCategoria === label;
          return (
            <div key={label} className="incd-5p-tab-wrap">
              <button
                type="button"
                className={`incd-5p-tab${isActive ? ' active' : ''}${count > 0 ? ' has-items' : ''}`}
                onClick={() => handleSelectCategoria(label)}
              >
                <span className="incd-5p-tab-label">{label}</span>
                {count > 0 && <span className="incd-5p-tab-badge">{count}</span>}
              </button>
              <div className="incd-5p-tooltip">
                <p className="incd-5p-tooltip-title">Ejemplos de evidencias</p>
                <ul>
                  {ejemplos.map(ej => <li key={ej}>{ej}</li>)}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      {/* Panel de la categoría activa */}
      {activeCategoria && (
        <div className="incd-5p-panel">
          {loading ? (
            <div className="incd-timeline-empty"><Loader2 size={16} className="incd-spin" /> Cargando...</div>
          ) : (
            <>
              {/* Lista de evidencias existentes */}
              {rowsFor(activeCategoria).length === 0 ? (
                <p className="incd-5p-empty">Sin evidencias cargadas para <strong>{activeCategoria}</strong></p>
              ) : (
                <div className="incd-5p-list">
                  {rowsFor(activeCategoria).map(ev => (
                    <div key={ev.id} className="incd-5p-item">
                      <div className="incd-5p-item-body">
                        {ev.descripcion && <p className="incd-5p-item-desc">{ev.descripcion}</p>}
                        {ev.adjunto_path && (
                          isImage(ev.adjunto_path) && signedUrls[ev.adjunto_path] ? (
                            <a href={signedUrls[ev.adjunto_path]} target="_blank" rel="noreferrer">
                              <img src={signedUrls[ev.adjunto_path]} alt="adjunto" className="incd-5p-thumb" />
                            </a>
                          ) : signedUrls[ev.adjunto_path] ? (
                            <a href={signedUrls[ev.adjunto_path]} target="_blank" rel="noreferrer" className="incd-5p-file-link">
                              <Upload size={13} /> Ver adjunto
                            </a>
                          ) : null
                        )}
                      </div>
                      <button className="incd-tl-btn del" onClick={() => handleDelete(ev)} title="Eliminar"><X size={13} /></button>
                    </div>
                  ))}
                </div>
              )}

              {/* Formulario de nueva evidencia */}
              <div className="incd-5p-add-form">
                <textarea
                  className="incd-textarea"
                  rows={2}
                  placeholder={`Descripción de la evidencia de ${activeCategoria}...`}
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                />
                <div className="incd-5p-add-row">
                  <button
                    type="button"
                    className={`incd-5p-file-btn${newFile ? ' has-file' : ''}`}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={14} />
                    {newFile ? newFile.name : 'Adjuntar archivo'}
                    {newFile && (
                      <span className="incd-5p-file-clear" onClick={e => { e.stopPropagation(); setNewFile(null); }}><X size={11} /></span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="incd-btn-primary incd-5p-confirm-btn"
                    onClick={handleAdd}
                    disabled={saving || (!newDesc.trim() && !newFile)}
                  >
                    {saving ? <Loader2 size={14} className="incd-spin" /> : <Check size={14} />}
                    Agregar
                  </button>
                </div>
                <input ref={fileRef} type="file" style={{ display: 'none' }} onChange={e => { setNewFile(e.target.files[0] || null); e.target.value = ''; }} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Timeline Section ───────────────────────────────────────────────────────── */
function TimelineSection({ incidenteId, onCountChange }) {
  const confirm = useConfirm();
  const { toast: appToast } = useToast();
  const { user } = useAuth();
  const today = hoyISO();

  // Estado para filas guardadas en DB (cuando ya hay id)
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(!!incidenteId);
  const [saving, setSaving]   = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm]   = useState({});

  // Fila de nueva entrada
  const [newRow, setNewRow] = useState({ fecha: today, hora: '', actividad: '' });

  const load = useCallback(async () => {
    if (!incidenteId) return;
    setLoading(true);
    const { data } = await fetchTimeline(incidenteId);
    const rows = data || [];
    setRows(rows);
    onCountChange?.(rows.length);
    setLoading(false);
  }, [incidenteId]);

  useEffect(() => { load(); }, [load]);

  const formatFecha = (d) => { if (!d) return '—'; const [y,m,dd] = d.split('-'); return `${dd}/${m}/${y}`; };
  const formatHora  = (h) => h ? h.slice(0, 5) : '—';

  /* ── Agregar fila ── */
  const handleAdd = async () => {
    if (!newRow.actividad.trim()) return;
    const entry = { fecha: newRow.fecha, hora: newRow.hora || null, actividad: newRow.actividad.trim() };

    setSaving(true);
    await insertTimeline({ ...entry, incidente_id: incidenteId, created_by: user?.id || null });
    setNewRow({ fecha: today, hora: '', actividad: '' });
    await load();
    setSaving(false);
  };

  /* ── Eliminar ── */
  const handleDelete = async (row) => {
    if (row.created_by && row.created_by !== user?.id) {
      appToast.warning('Solo podés eliminar entradas que vos mismo creaste.'); return;
    }
    if (!(await confirm({ message: '¿Eliminar esta entrada del timeline?', destructive: true }))) return;
    const { error } = await deleteTimeline(row.id);
    if (!error) setRows(r => r.filter(x => x.id !== row.id));
  };

  /* ── Editar (solo filas DB) ── */
  const startEdit = (row) => { setEditingId(row.id); setEditForm({ fecha: row.fecha, hora: row.hora || '', actividad: row.actividad }); };

  const handleSaveEdit = async () => {
    if (!editForm.actividad.trim()) return;
    await updateTimeline(editingId, { fecha: editForm.fecha, hora: editForm.hora || null, actividad: editForm.actividad.trim() });
    setEditingId(null);
    await load();
  };

  // Filas a mostrar ordenadas por fecha+hora
  const allRows = rows.slice().sort((a, b) => {
    const ka = `${a.fecha || ''}${a.hora || '99:99'}`;
    const kb = `${b.fecha || ''}${b.hora || '99:99'}`;
    return ka.localeCompare(kb);
  });

  return (
    <div className="incd-form-section">
      <div className="incd-section-title">Línea del tiempo / Cronología</div>

      <div className="incd-timeline-table-wrap">
        <table className="incd-timeline-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Fecha</th>
              <th style={{ width: 80 }}>Hora</th>
              <th>Actividad</th>
              <th style={{ width: 72 }}></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4}><div className="incd-timeline-empty">Cargando...</div></td></tr>
            ) : allRows.length === 0 ? (
              <tr><td colSpan={4}><div className="incd-timeline-empty">Sin eventos — agregá la primera fila abajo</div></td></tr>
            ) : allRows.map((row) => (
              editingId === row.id ? (
                <tr key={row.id} className="incd-timeline-editing">
                  <td><input type="date" className="incd-tl-input" value={editForm.fecha}     onChange={e => setEditForm(f => ({ ...f, fecha: e.target.value }))} /></td>
                  <td><input type="time" className="incd-tl-input" value={editForm.hora}      onChange={e => setEditForm(f => ({ ...f, hora:  e.target.value }))} /></td>
                  <td><input type="text" className="incd-tl-input" value={editForm.actividad} onChange={e => setEditForm(f => ({ ...f, actividad: e.target.value }))} autoFocus /></td>
                  <td>
                    <div className="incd-tl-actions">
                      <button className="incd-tl-btn save"   onClick={handleSaveEdit}           title="Guardar"><Check size={13} /></button>
                      <button className="incd-tl-btn cancel" onClick={() => setEditingId(null)} title="Cancelar"><X size={13} /></button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={row.id}>
                  <td className="incd-tl-fecha" data-hora={formatHora(row.hora)}>{formatFecha(row.fecha)}</td>
                  <td className="incd-tl-hora">{formatHora(row.hora)}</td>
                  <td className="incd-tl-actividad">{row.actividad}</td>
                  <td>
                    <div className="incd-tl-actions">
                      <button className="incd-tl-btn edit" onClick={() => startEdit(row)} title="Editar"><Clock size={13} /></button>
                      <button className="incd-tl-btn del"  onClick={() => handleDelete(row)} title="Eliminar"><X size={13} /></button>
                    </div>
                  </td>
                </tr>
              )
            ))}

            {/* Nueva entrada */}
            <tr className="incd-timeline-new-row">
              <td colSpan={4}>
                <div className="incd-tl-new-inner">
                  <div className="incd-tl-new-dates">
                    <input type="date" className="incd-tl-input" value={newRow.fecha} onChange={e => setNewRow(r => ({ ...r, fecha: e.target.value }))} />
                    <input type="time" className="incd-tl-input" value={newRow.hora}  onChange={e => setNewRow(r => ({ ...r, hora:  e.target.value }))} />
                  </div>
                  <div className="incd-tl-new-actividad">
                    <input type="text" className="incd-tl-input" placeholder="Describí la actividad o evento..." value={newRow.actividad}
                      onChange={e => setNewRow(r => ({ ...r, actividad: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }} />
                    <button className="incd-tl-btn add" onClick={handleAdd} disabled={saving || !newRow.actividad.trim()} title="Agregar">
                      {saving ? <Loader2 size={13} className="incd-spin" /> : <Check size={13} />}
                    </button>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
