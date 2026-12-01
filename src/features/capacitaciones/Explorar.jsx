import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { BookOpen, Compass, Globe, Lock, Users } from 'lucide-react';
import { Select } from '../../components/common';
import { fetchPortalesConfig, savePortalAcceso } from '../../services/portalesService';
import { fetchDirectorioProfiles } from '../../services/usuariosService';
import { puedeVerPortal } from '../../lib/visibilidad';
import { areasDePortal, slugDePortal, portalPorSlug } from './portalesRegistry';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import './Explorar.css';

import PortalCMASS from './portales/PortalCMASS';
import PortalAdministracion from './portales/PortalAdministracion';
import PortalCapitalHumano from './portales/PortalCapitalHumano';
import PortalCIO from './portales/PortalCIO';

// ----------------------------------------------------------------------
// REGISTRO DE PORTALES
// ----------------------------------------------------------------------
const PORTALES_HARDCODEADOS = {
  'CMASS': {
    titulo: 'Portal de CMASS',
    descripcion: 'Calidad, Medio Ambiente, Seguridad y Salud Ocupacional.',
    componente: <PortalCMASS />,
  },
  'Administración': {
    titulo: 'Portal de Administración',
    descripcion: 'Métricas de facturación, enlaces a AFIP y sistemas ERP.',
    componente: <PortalAdministracion />,
  },
  'Capital Humano': {
    titulo: 'Portal de Capital Humano',
    descripcion: 'Gestión de personas: búsquedas, beneficios, capacitación y desarrollo.',
    componente: <PortalCapitalHumano />,
  },
  'CIO': {
    titulo: 'Portal CIO — Tecnología e Innovación',
    descripcion: 'Centro Integral de Operaciones: gestión y monitoreo de los trabajos, flota, sistemas y procesos de la compañía.',
    componente: <PortalCIO />,
  },
};

const TODOS_LOS_DEPTS = Object.keys(PORTALES_HARDCODEADOS);

// ----------------------------------------------------------------------
// COMPONENTE PRINCIPAL
// ----------------------------------------------------------------------
const Explorar = () => {
  const { profile } = useAuth();
  const { portal: slugUrl } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'superadmin';
  const myDept = profile?.department || 'General';

  const [config, setConfig] = useState({}); // { [dept]: { publico, usuarios_ids } }
  const [loadingVis, setLoadingVis] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [personas, setPersonas] = useState([]);

  useEffect(() => {
    fetchPortalesConfig().then(({ data }) => {
      const map = {};
      data.forEach(r => { map[r.departamento] = { publico: !!r.publico, usuarios_ids: r.usuarios_ids ?? [] }; });
      setConfig(map);
      setLoadingVis(false);
    });
  }, []);

  // Solo los admins configuran el acceso: cargamos la lista de personas para el selector.
  useEffect(() => {
    if (isAdmin) fetchDirectorioProfiles().then(({ data }) => setPersonas(data ?? []));
  }, [isAdmin]);

  // Portales accesibles: admins → todos · resto → públicos, el de su área y los que les habilitaron.
  const opcionesSelector = loadingVis
    ? (TODOS_LOS_DEPTS.includes(myDept) ? [myDept] : [])
    : TODOS_LOS_DEPTS.filter(dept => puedeVerPortal(profile, dept, config[dept], areasDePortal(dept)));

  // Portal propio: el que tiene mi departamento entre sus áreas (ej. Recursos Humanos → Capital Humano)
  const miPortal = TODOS_LOS_DEPTS.find(d => areasDePortal(d).some(a => a.trim().toLowerCase() === myDept.trim().toLowerCase())) ?? myDept;
  const defaultDept = opcionesSelector.includes(miPortal)
    ? miPortal
    : opcionesSelector[0] ?? miPortal;

  // El portal abierto sale de la URL (/explorar/<slug>); sin slug, se abre el propio.
  const deptUrl = slugUrl ? portalPorSlug(slugUrl) : null;
  const selectedDept = deptUrl ?? defaultDept;
  const irAPortal = (dept) => {
    const slug = slugDePortal(dept);
    if (slug) navigate(`/explorar/${slug}`);
  };
  // Portal privado al que este usuario no tiene acceso (entró por link directo)
  const sinPermiso = !loadingVis && !!deptUrl && !opcionesSelector.includes(deptUrl);

  const cfgActual = config[selectedDept] ?? { publico: false, usuarios_ids: [] };

  const guardarAcceso = async (cambios) => {
    if (!isAdmin) return;
    const dept = selectedDept;
    const previo = config[dept] ?? { publico: false, usuarios_ids: [] };
    setConfig(c => ({ ...c, [dept]: { ...previo, ...cambios } })); // optimista
    setGuardando(true);
    const { error } = await savePortalAcceso(dept, cambios);
    setGuardando(false);
    if (error) {
      setConfig(c => ({ ...c, [dept]: previo }));
      toast.error('No se pudo guardar el acceso a este portal.');
    }
  };

  const personaOptions = personas.map(p => ({
    value: p.id,
    label: p.full_name || p.email,
    description: [p.job_title, p.department].filter(Boolean).join(' · ') || undefined,
  }));
  const areasSel = areasDePortal(selectedDept).map(a => a.trim().toLowerCase());
  const delArea = personas.filter(p => areasSel.includes((p.department ?? '').trim().toLowerCase())).length;

  const portalActivo = PORTALES_HARDCODEADOS[selectedDept];
  const sinAcceso = !loadingVis && opcionesSelector.length === 0;

  // /explorar/<slug-inexistente> → /explorar
  if (slugUrl && !deptUrl) return <Navigate to="/explorar" replace />;
  // /explorar sin portal → URL del portal por defecto, para que siempre sea compartible
  if (!slugUrl && !loadingVis && opcionesSelector.length > 0 && slugDePortal(defaultDept)) {
    return <Navigate to={`/explorar/${slugDePortal(defaultDept)}`} replace />;
  }

  return (
    <div className="explorar-container">
      <div className="explorar-header">
        <div className="explorar-title">
          <h2>Explorar{sinAcceso ? '' : `: ${selectedDept}`}</h2>
          <p>{portalActivo && !sinAcceso ? portalActivo.titulo : 'Espacio de trabajo departamental'}</p>
          {portalActivo?.descripcion && !sinAcceso && (
            <p style={{ fontSize: 14, color: 'var(--text-main)', marginTop: 4 }}>
              {portalActivo.descripcion}
            </p>
          )}
        </div>

        {/* Selector unificado: visible si hay más de una opción */}
        {!loadingVis && opcionesSelector.length > 1 && (
          <div className="admin-selector">
            <Compass size={18} color="var(--text-muted)" />
            <Select
              size="sm"
              aria-label="Portal"
              value={selectedDept}
              onChange={irAPortal}
              options={opcionesSelector.map(dept => ({ value: dept, label: dept }))}
            />
          </div>
        )}
      </div>

      {/* Acceso al portal — solo admins, solo cuando hay portal */}
      {isAdmin && !loadingVis && portalActivo && !sinPermiso && (
        <div className="portal-visibilidad-bar">
          <div className="portal-acceso-top">
            <span className="visibilidad-label">
              {cfgActual.publico
                ? <><Globe size={14} /> Público · todos los empleados</>
                : <><Lock size={14} /> Privado · {delArea || 'las personas'} de {selectedDept}{cfgActual.usuarios_ids.length ? ` + ${cfgActual.usuarios_ids.length} habilitado${cfgActual.usuarios_ids.length !== 1 ? 's' : ''}` : ''}</>}
              {guardando && <span className="portal-acceso-saving">Guardando…</span>}
            </span>
            <div className="portal-acceso-seg" role="radiogroup" aria-label="Acceso al portal">
              <button type="button" role="radio" aria-checked={cfgActual.publico} className={cfgActual.publico ? 'active' : ''} disabled={guardando} onClick={() => !cfgActual.publico && guardarAcceso({ publico: true })}>
                <Globe size={13} /> Público
              </button>
              <button type="button" role="radio" aria-checked={!cfgActual.publico} className={!cfgActual.publico ? 'active' : ''} disabled={guardando} onClick={() => cfgActual.publico && guardarAcceso({ publico: false })}>
                <Lock size={13} /> Privado
              </button>
            </div>
          </div>
          {!cfgActual.publico && (
            <div className="portal-acceso-users">
              <label htmlFor="portal-acceso-users"><Users size={13} /> Usuarios habilitados (además de {selectedDept})</label>
              <Select
                id="portal-acceso-users"
                multiple
                searchable
                value={cfgActual.usuarios_ids}
                onChange={v => guardarAcceso({ usuarios_ids: v || [] })}
                placeholder={personas.length ? 'Buscar personas…' : 'Cargando personas…'}
                options={personaOptions}
              />
            </div>
          )}
        </div>
      )}

      {/* Contenido del portal */}
      {sinPermiso ? (
        <div className="no-seccion">
          <Lock size={48} color="var(--text-muted)" />
          <h3>Este portal es privado</h3>
          <p>No tenés acceso a {selectedDept}. Si lo necesitás, pedíselo a un administrador.</p>
          {opcionesSelector.length > 0 && (
            <button type="button" className="btn-toggle-visibilidad" onClick={() => irAPortal(defaultDept)}>
              Ir a {defaultDept}
            </button>
          )}
        </div>
      ) : sinAcceso ? (
        <div className="no-seccion">
          <Lock size={48} color="var(--text-muted)" />
          <h3>No tenés portales disponibles</h3>
          <p>Si necesitás acceso a la sección de otra área, pedíselo a un administrador.</p>
        </div>
      ) : portalActivo ? (
        portalActivo.componente
      ) : (
        <div className="no-seccion">
          <BookOpen size={48} color="var(--text-muted)" />
          <h3>No hay un diseño codificado para {selectedDept}</h3>
          <p>Abierto a sugerencias. Pedile al equipo de Sistemas que programe el código para esta sección.</p>
        </div>
      )}
    </div>
  );
};

export default Explorar;
