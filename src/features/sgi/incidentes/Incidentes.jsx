import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatFecha } from '../../../lib/fechas';
import { AlertTriangle, Plus, AlertCircle, Megaphone } from 'lucide-react';
import { Select } from '../../../components/common';
import { fetchIncidentesAbiertos, fetchIncidentesGerencias, fetchIncidentesSitios, fetchIncidentes } from '../../../services/sgiService';
import './Incidentes.css';

const PASOS = [
  { paso: 1, label: 'Registrar el Incidente' },
  { paso: 2, label: 'Evidencias' },
  { paso: 3, label: 'Designar el equipo de Análisis' },
  { paso: 4, label: 'Análisis de Causa Raíz' },
  { paso: 5, label: 'Plan de Trabajo' },
  { paso: 6, label: 'Verificar la Eficacia' },
];


const TIPO_INCIDENTE_FILTERS = [
  { label: 'Personal',   value: 'Personal' },
  { label: 'Vehicular',  value: 'Vehicular' },
  { label: 'Ambiental',  value: 'Ambiental' },
  { label: 'Industrial', value: 'Industrial' },
];

const CLASIFICACION_FILTERS = [
  { label: 'Relevante', value: 'Relevante', color: '#F59E0B' },
  { label: 'Crítica',   value: 'Crítica',   color: '#E71D36' },
  { label: 'Mayor',     value: 'Mayor',     color: '#8B5CF6' },
];

const CLASE_FILTERS = [
  { label: 'Todos',      value: null },
  { label: 'Incidentes', value: 'incidente' },
  { label: 'Eventos',    value: 'evento' },
];

const esEvento = (h) => h.tipo === 'Evento';

const formatDate = (dateStr) => formatFecha(dateStr);

function SkeletonRow() {
  return (
    <tr className="inc-skeleton-row">
      {[70, 100, 110, 220, 130, 110, 110, 100, 90].map((w, i) => (
        <td key={i}>
          <div className="inc-skeleton-cell" style={{ width: w }} />
        </td>
      ))}
    </tr>
  );
}

export default function Incidentes() {
  const navigate = useNavigate();
  const [incidentes, setIncidentes] = useState([]);
  const [allAbiertos, setAllAbiertos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [estadoFilter, setEstadoFilter] = useState('todos');
  const [pasoFilter, setPasoFilter] = useState(null);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [gerenciaFilter, setGerenciaFilter] = useState('');
  const [gerencias, setGerencias] = useState([]);
  const [sitioFilter, setSitioFilter] = useState('');
  const [sitios, setSitios] = useState([]);
  const [tipoIncidenteFilter, setTipoIncidenteFilter] = useState(null);
  const [clasificacionFilter, setClasificacionFilter] = useState(null);
  const [claseFilter, setClaseFilter] = useState(null); // null | 'incidente' | 'evento'

  useEffect(() => {
    fetchIncidentesAbiertos().then(({ data }) => setAllAbiertos(data ?? []));
  }, []);

  useEffect(() => {
    fetchIncidentesGerencias().then(({ data }) => setGerencias(data ?? []));
    fetchIncidentesSitios().then(({ data }) => setSitios(data ?? []));
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await fetchIncidentes({
        estado: estadoFilter,
        clase: claseFilter,
        fechaDesde,
        fechaHasta,
        paso: pasoFilter,
        gerencia: gerenciaFilter,
        sitio: sitioFilter,
        tipoIncidente: tipoIncidenteFilter,
        clasificacion: clasificacionFilter,
      });
      if (error) throw error;
      setIncidentes(data ?? []);
    } catch (err) {
      console.error('Error fetching incidentes:', err);
    } finally {
      setLoading(false);
    }
  }, [estadoFilter, claseFilter, fechaDesde, fechaHasta, pasoFilter, gerenciaFilter, sitioFilter, tipoIncidenteFilter, clasificacionFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Los pasos son del circuito de incidentes: los Eventos (reporte inicial) se cuentan aparte.
  const incidentesAbiertos = allAbiertos.filter(h => !esEvento(h));
  const eventosAbiertos = allAbiertos.length - incidentesAbiertos.length;
  const countByPaso = PASOS.map(({ paso }) =>
    incidentesAbiertos.filter(h => (h.paso_actual || 1) === paso).length
  );
  const totalAbiertos = incidentesAbiertos.length;

  return (
    <div className="inc-container">
      {/* Header */}
      <div className="inc-page-header">
        <div className="inc-header-icon">
          <AlertTriangle size={24} />
        </div>
        <div className="inc-header-text">
          <h2>Incidentes</h2>
          <p>Gestión y seguimiento de accidentes, incidentes y casi accidentes</p>
        </div>
        <div className="inc-header-actions">
          <button className="inc-btn-primary" onClick={() => navigate('/sgi/incidentes/nuevo')}>
            <Plus size={16} />
            Nuevo Incidente
          </button>
        </div>
      </div>

      {/* Resumen por paso */}
      <div className="inc-paso-summary">
        <div
          className={`inc-paso-summary-card inc-paso-total${pasoFilter === null ? ' inc-paso-active' : ''}`}
          onClick={() => { setPasoFilter(null); setEstadoFilter('todos'); setClaseFilter(null); }}
        >
          <div className="inc-paso-summary-badge inc-paso-total-badge">∑</div>
          <span className="inc-paso-summary-count">{totalAbiertos}</span>
          <span className="inc-paso-summary-label">Total abiertos</span>
        </div>
        {PASOS.map(({ paso, label }, i) => (
          <div
            key={paso}
            className={`inc-paso-summary-card${pasoFilter === paso ? ' inc-paso-active' : ''}${countByPaso[i] === 0 ? ' inc-paso-empty' : ''}`}
            onClick={() => { setPasoFilter(pasoFilter === paso ? null : paso); setEstadoFilter('abierto'); if (claseFilter === 'evento') setClaseFilter(null); }}
          >
            <div className="inc-paso-summary-badge">{paso}</div>
            <span className="inc-paso-summary-count">{countByPaso[i]}</span>
            <span className="inc-paso-summary-label">{label}</span>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="inc-toolbar">
        <div className="inc-toolbar-row1">
          <div className="inc-toolbar-right">
          <div className="inc-daterange">
            <input
              type="date"
              className="inc-daterange-input"
              value={fechaDesde}
              onChange={e => setFechaDesde(e.target.value)}
              title="Desde"
            />
            <span className="inc-daterange-sep">→</span>
            <input
              type="date"
              className="inc-daterange-input"
              value={fechaHasta}
              onChange={e => setFechaHasta(e.target.value)}
              title="Hasta"
            />
            {(fechaDesde || fechaHasta) && (
              <button className="inc-filter-clear" onClick={() => { setFechaDesde(''); setFechaHasta(''); }} title="Limpiar fechas">✕</button>
            )}
          </div>

          <div className="inc-select-wrap">
            <Select size="sm" value={gerenciaFilter} onChange={setGerenciaFilter} options={[{ value: '', label: 'Todas las gerencias' }, ...gerencias]} aria-label="Gerencia" />
            {gerenciaFilter && (
              <button className="inc-filter-clear" onClick={() => setGerenciaFilter('')} title="Limpiar gerencia">✕</button>
            )}
          </div>

          <div className="inc-select-wrap">
            <Select size="sm" value={sitioFilter} onChange={setSitioFilter} options={[{ value: '', label: 'Todos los sitios' }, ...sitios]} aria-label="Sitio" />
            {sitioFilter && (
              <button className="inc-filter-clear" onClick={() => setSitioFilter('')} title="Limpiar sitio">✕</button>
            )}
          </div>

          <div className="inc-estado-toggle" role="group" aria-label="Incidentes o eventos">
            {CLASE_FILTERS.map(c => (
              <button
                key={c.label}
                className={`inc-estado-btn${claseFilter === c.value ? ' active' : ''}${c.value === 'evento' ? ' inc-clase-evento' : ''}`}
                onClick={() => { setClaseFilter(c.value); if (c.value === 'evento') setPasoFilter(null); }}
              >
                {c.value === 'evento' && <Megaphone size={13} aria-hidden="true" />}
                {c.label}
                {c.value === 'evento' && eventosAbiertos > 0 && <span className="inc-clase-count" title="Eventos abiertos">{eventosAbiertos}</span>}
              </button>
            ))}
          </div>

          <div className="inc-estado-toggle">
            {[
              { label: 'Todos',   value: 'todos' },
              { label: 'Abierto', value: 'abierto' },
              { label: 'Cerrado', value: 'cerrado' },
            ].map(e => (
              <button
                key={e.value}
                className={`inc-estado-btn${estadoFilter === e.value ? ' active' : ''}`}
                onClick={() => setEstadoFilter(e.value)}
              >
                {e.label}
              </button>
            ))}
          </div>
          </div>
        </div>

        <div className="inc-filter-pills inc-filter-pills-clasif">
          {TIPO_INCIDENTE_FILTERS.map(f => (
            <button
              key={f.value}
              className={`inc-pill inc-pill-sm${tipoIncidenteFilter === f.value ? ' active' : ''}`}
              onClick={() => setTipoIncidenteFilter(tipoIncidenteFilter === f.value ? null : f.value)}
            >
              {f.label}
            </button>
          ))}
          <span className="inc-filter-divider" />
          {CLASIFICACION_FILTERS.map(f => (
            <button
              key={f.value}
              className={`inc-pill inc-pill-sm${clasificacionFilter === f.value ? ' active' : ''}`}
              onClick={() => setClasificacionFilter(clasificacionFilter === f.value ? null : f.value)}
              style={clasificacionFilter === f.value ? { borderColor: f.color, color: f.color, background: `${f.color}18` } : {}}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="inc-table-wrapper">
        <table className="inc-table">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Criticidad</th>
              <th>Nro.</th>
              <th>Fecha</th>
              <th>Gerencia</th>
              <th>Sitio</th>
              <th>Emisor</th>
              <th>Progreso</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
            ) : incidentes.length === 0 ? (
              <tr>
                <td colSpan={9}>
                  <div className="inc-empty">
                    <div className="inc-empty-icon">
                      <AlertCircle size={26} />
                    </div>
                    <p>{claseFilter === 'evento' ? 'No hay eventos registrados' : 'No hay incidentes registrados'}</p>
                    <span>
                      {estadoFilter !== 'todos' || claseFilter
                        ? 'Intenta cambiar los filtros aplicados'
                        : 'Registrá el primer incidente con el botón "Nuevo Incidente"'}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              incidentes.map(h => {
                const paso = h.paso_actual || 1;
                const pct = Math.round((paso / PASOS.length) * 100);
                return (
                  <tr key={h.id} className={esEvento(h) ? 'inc-row-evento' : undefined} onClick={() => navigate(`/sgi/incidentes/${h.id}`)}>
                    <td>
                      {esEvento(h) ? (
                        <span className="inc-tipo-badge inc-tipo-evento"><Megaphone size={11} aria-hidden="true" /> Evento</span>
                      ) : h.tipo_incidente && (
                        <span className={`inc-tipo-badge ${h.tipo_incidente.replace(' ', '-')}`}>{h.tipo_incidente}</span>
                      )}
                    </td>
                    <td>
                      {h.clasificacion && (() => {
                        const c = CLASIFICACION_FILTERS.find(f => f.value === h.clasificacion);
                        const color = c?.color || '#9ca3af';
                        return <span style={{ background: color + '20', color, borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{h.clasificacion}</span>;
                      })()}
                    </td>
                    <td>
                      <span className="inc-numero">{h.numero || '—'}</span>
                    </td>
                    <td>
                      <span className="inc-fecha">{formatDate(h.fecha)}</span>
                    </td>
                    <td>
                      <span className="inc-gerencia">{h.gerencia || '—'}</span>
                    </td>
                    <td>
                      <span className="inc-gerencia">{(esEvento(h) ? h.lugar : h.sitio) || '—'}</span>
                    </td>
                    <td>
                      <span className="inc-emisor">{h.emisor_nombre || h.nombre_reporta || '—'}</span>
                    </td>
                    <td>
                      {esEvento(h) ? (
                        <span className="inc-evento-reporte">Reporte inicial</span>
                      ) : (
                      <div className="inc-paso-cell">
                        <svg width="34" height="34" viewBox="0 0 36 36" className="inc-paso-ring">
                          <circle cx="18" cy="18" r="14" className="inc-paso-ring-bg" />
                          <circle cx="18" cy="18" r="14" className="inc-paso-ring-fill"
                            strokeDasharray={`${(pct * 87.96 / 100).toFixed(1)} 87.96`}
                          />
                        </svg>
                        <span className="inc-paso-label">Paso {paso}/{PASOS.length}</span>
                      </div>
                      )}
                    </td>
                    <td>
                      <span className={`inc-estado-badge ${h.estado}`}>{h.estado}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
