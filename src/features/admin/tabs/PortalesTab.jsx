import React, { useState, useEffect, useMemo } from 'react';
import { Globe, Lock, Users, ChevronDown } from 'lucide-react';
import { fetchPortalesConfig, savePortalAcceso } from '../../../services/portalesService';
import { fetchDirectorioProfiles } from '../../../services/usuariosService';
import { LoadingSpinner, Select, useToast } from '../../../components/common';
import { PORTALES_INFO, areasDePortal } from '../../capacitaciones/portalesRegistry';

const mismaArea = (p, dept) => areasDePortal(dept).some(a => a.trim().toLowerCase() === (p.department ?? '').trim().toLowerCase());

/**
 * Admin › Portales: quién puede entrar a cada sección de Explorar.
 * Público → todos los empleados. Privado → su área + los usuarios elegidos acá. Los admins ven todo.
 */
const PortalesTab = () => {
  const { toast } = useToast();
  const [config, setConfig] = useState({});   // { [dept]: { publico, usuarios_ids } }
  const [personas, setPersonas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(null);
  const [abierto, setAbierto] = useState(null);

  useEffect(() => {
    Promise.all([fetchPortalesConfig(), fetchDirectorioProfiles()]).then(([cfgRes, pRes]) => {
      const map = {};
      cfgRes.data.forEach(r => { map[r.departamento] = { publico: !!r.publico, usuarios_ids: r.usuarios_ids ?? [] }; });
      setConfig(map);
      setPersonas(pRes.data ?? []);
      setLoading(false);
    });
  }, []);

  const personaOptions = useMemo(() => personas.map(p => ({
    value: p.id,
    label: p.full_name || p.email,
    description: [p.job_title, p.department].filter(Boolean).join(' · ') || undefined,
  })), [personas]);

  const guardar = async (dept, cambios) => {
    const previo = config[dept] ?? { publico: false, usuarios_ids: [] };
    setConfig(c => ({ ...c, [dept]: { ...previo, ...cambios } })); // optimista
    setGuardando(dept);
    const { error } = await savePortalAcceso(dept, cambios);
    setGuardando(null);
    if (error) {
      setConfig(c => ({ ...c, [dept]: previo }));
      toast.error('No se pudo guardar el acceso', { description: error.message });
    }
  };

  if (loading) return <section className="adm-section"><LoadingSpinner /></section>;

  return (
    <div>
      <div className="adm-pane-head">
        <h3>Acceso a Explorar</h3>
        <p>
          Definí quién puede entrar a cada sección de Explorar. <strong>Público</strong>: todos los empleados.{' '}
          <strong>Privado</strong>: solo las personas de esa área y los usuarios que habilites acá.
        </p>
      </div>

      <ul className="adm-list">
        {PORTALES_INFO.map(({ departamento, titulo, descripcion }) => {
          const cfg = config[departamento] ?? { publico: false, usuarios_ids: [] };
          const delArea = personas.filter(p => mismaArea(p, departamento)).length;
          const extra = cfg.usuarios_ids.length;
          const expandido = abierto === departamento;
          const ocupado = guardando === departamento;

          return (
            <li key={departamento} className={`adm-row portal-acc${expandido ? ' open' : ''}`}>
              <div className="portal-acc-main">
                <span className="adm-row-icon">
                  {cfg.publico ? <Globe size={18} strokeWidth={1.5} /> : <Lock size={18} strokeWidth={1.5} />}
                </span>
                <div className="adm-row-info">
                  <div className="adm-row-title">
                    {titulo}
                    <span className={`adm-badge${cfg.publico ? '' : ' neutral'}`}>{cfg.publico ? 'Público' : 'Privado'}</span>
                  </div>
                  <div className="adm-row-meta">
                    {ocupado
                      ? 'Guardando…'
                      : cfg.publico
                        ? 'Todos los empleados'
                        : `${delArea} de ${departamento}${extra ? ` + ${extra} usuario${extra !== 1 ? 's' : ''} habilitado${extra !== 1 ? 's' : ''}` : ''}`}
                    {!ocupado && <span className="portal-acc-desc"> · {descripcion}</span>}
                  </div>
                </div>
                <div className="org-segmented" role="radiogroup" aria-label={`Acceso a ${titulo}`}>
                  <button type="button" role="radio" aria-checked={cfg.publico} className={cfg.publico ? 'active' : ''} onClick={() => !cfg.publico && guardar(departamento, { publico: true })}>
                    <Globe size={13} strokeWidth={1.5} /> Público
                  </button>
                  <button type="button" role="radio" aria-checked={!cfg.publico} className={!cfg.publico ? 'active' : ''} onClick={() => cfg.publico && guardar(departamento, { publico: false })}>
                    <Lock size={13} strokeWidth={1.5} /> Privado
                  </button>
                </div>
                <button
                  type="button"
                  className="adm-action"
                  aria-expanded={expandido}
                  aria-label={`Usuarios habilitados en ${titulo}`}
                  title="Usuarios habilitados"
                  onClick={() => setAbierto(expandido ? null : departamento)}
                >
                  <Users size={16} strokeWidth={1.5} />
                  {extra > 0 && <span className="portal-acc-count">{extra}</span>}
                  <ChevronDown size={14} strokeWidth={1.5} className="portal-acc-chev" />
                </button>
              </div>

              {expandido && (
                <div className="portal-acc-users">
                  <label htmlFor={`portal-users-${departamento}`}>Usuarios habilitados (además de {departamento})</label>
                  <Select
                    id={`portal-users-${departamento}`}
                    multiple
                    searchable
                    value={cfg.usuarios_ids}
                    onChange={v => guardar(departamento, { usuarios_ids: v || [] })}
                    placeholder="Buscar personas…"
                    options={personaOptions}
                  />
                  <p className="adm-footnote">
                    {cfg.publico
                      ? 'El portal es público: estos usuarios se conservan por si lo volvés a hacer privado.'
                      : 'Solo estas personas y las del área pueden entrar mientras el portal sea privado.'}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="adm-footnote">
        Los administradores ven todos los portales. Los cambios se aplican al recargar Explorar.
      </p>
    </div>
  );
};

export default PortalesTab;
