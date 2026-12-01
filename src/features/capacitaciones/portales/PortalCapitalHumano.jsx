import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig, useInView, animate } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { Compass, HelpCircle, Target, Heart, ShieldCheck, TrendingUp, Star, Search, Laptop, ReceiptText, Users, Check, ExternalLink, Plus, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';
import './PortalCapitalHumano.css';
import fotoRomanCoronel from '../../../assets/roman_coronel.jpeg';

// ── Animaciones ──────────────────────────────────────────────────────────────
// Todas respetan "reducir movimiento" del sistema (MotionConfig reducedMotion="user").
const EASE = [0.22, 1, 0.36, 1];
// Sección que aparece al entrar en pantalla
const REVEAL = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.12 },
  transition: { duration: 0.6, ease: EASE },
};
// Elementos de una lista que entran en cascada
const enCascada = (i, base = 0) => ({
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.45, ease: EASE, delay: base + i * 0.07 },
});

/** Número que cuenta desde 0 cuando entra en pantalla (ej. +700). */
const Contador = ({ valor, prefijo = '' }) => {
  const ref = useRef(null);
  const visible = useInView(ref, { once: true, amount: 0.6 });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!visible) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setN(valor); return undefined; }
    const ctrl = animate(0, valor, { duration: 1.6, ease: EASE, onUpdate: v => setN(Math.round(v)) });
    return () => ctrl.stop();
  }, [visible, valor]);
  return <span ref={ref} className="ch-stat-num" aria-label={`${prefijo}${valor}`}>{prefijo}{n}</span>;
};

// Las secciones del portal se van sumando debajo del hero; los botones bajan a cada una.
const irA = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

// Mensaje de la Gerencia. `foto`: URL de la imagen (si no hay, se muestran las iniciales).
const GERENCIA = {
  nombre: 'Román Coronel',
  cargo: 'Gerente de Capital Humano',
  fecha: 'Noviembre 2026',
  foto: fotoRomanCoronel,
};

const VALORES = [
  { icon: Heart, titulo: 'Cercanía', texto: 'Estamos donde está la gente: en las bases, en las obras y en la oficina. Escuchamos antes de responder.' },
  { icon: ShieldCheck, titulo: 'Confianza', texto: 'Cuidamos la información de las personas, cumplimos lo que decimos y actuamos con transparencia.' },
  { icon: Target, titulo: 'Compromiso con el negocio', texto: 'Entendemos los desafíos de cada operación y acompañamos a los líderes a resolverlos.' },
  { icon: TrendingUp, titulo: 'Mejora continua', texto: 'Revisamos nuestros procesos para que cada gestión sea más simple, ágil y precisa.' },
  { icon: Star, titulo: 'Desarrollo de las personas', texto: 'Creemos que cuando las personas crecen, Ribeiro crece.' },
];

/**
 * Una persona en silueta, dibujada alrededor del centro de la cabeza (0,0) y escalada con `s`.
 * Cabeza r=18 · cuello · hombros redondeados · tocado: casco de obra, pelo corto o pelo largo.
 */
const Persona = ({ x, y, s = 1, tocado = 'casco', franja = false }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {tocado === 'largo' && <rect x="-21" y="-21" width="42" height="52" rx="21" />}
    <path d="M-48 400V62Q-48 30-16 26H16Q48 30 48 62V400Z" />
    <rect x="-7" y="12" width="14" height="16" rx="3" />
    <circle r="18" />
    {tocado === 'casco' && (
      <>
        {/* cúpula sobre la cabeza + nervio + ala, con una luz entre el ala y la cara */}
        <path d="M-22 -11A22 20 0 0 1 22 -11Z" />
        <rect x="-3" y="-31" width="6" height="12" rx="3" />
        <rect x="-31" y="-13" width="62" height="6" rx="3" />
        <rect className="ch-crowd-gap" x="-16" y="-7" width="32" height="2" />
      </>
    )}
    {tocado === 'corto' && <path d="M-19 -2V-6A19 19 0 0 1 19 -6V-2Q10 -12 0 -12Q-10 -12 -19 -2Z" />}
    {franja && <rect className="ch-crowd-stripe" x="-48" y="72" width="96" height="6" />}
  </g>
);

/** Ilustración: equipo de trabajo (fila de atrás + fila de adelante) sobre el amarillo de marca. */
const Equipo = ({ className = 'ch-hero-crowd' }) => (
  <svg className={className} viewBox="0 0 520 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
    <g className="ch-crowd-back">
      {[
        { x: 58, y: 78, s: 0.92, tocado: 'casco', franja: true },
        { x: 186, y: 88, s: 0.86, tocado: 'largo' },
        { x: 330, y: 74, s: 0.92, tocado: 'casco', franja: true },
        { x: 466, y: 66, s: 0.92, tocado: 'corto', franja: true },
      ].map((p, i) => (
        <motion.g key={i} initial={{ y: 60, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: EASE, delay: 0.15 + i * 0.1 }}>
          <Persona {...p} />
        </motion.g>
      ))}
    </g>
    <g className="ch-crowd-front">
      {[
        { x: 122, y: 126, s: 1.1, tocado: 'casco' },
        { x: 262, y: 134, s: 1.05, tocado: 'corto' },
        { x: 404, y: 126, s: 1.1, tocado: 'largo' },
      ].map((p, i) => (
        <motion.g key={i} initial={{ y: 70, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: EASE, delay: 0.5 + i * 0.12 }}>
          <Persona {...p} />
        </motion.g>
      ))}
    </g>
  </svg>
);

/** Banner negro de sección con la ilustración del equipo atenuada a la derecha. */
const Banner = ({ id, titulo, children, accion, eyebrow, extra }) => (
  <div className="ch-banner">
    <motion.div className="ch-banner-text" initial={{ opacity: 0, x: -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease: EASE, delay: 0.1 }}>
      {eyebrow && <span className="ch-eyebrow">{eyebrow}</span>}
      <h3 id={id}>{titulo}</h3>
      <p>{children}</p>
      {extra}
    </motion.div>
    <Equipo className="ch-banner-crowd" />
    {accion && <div className="ch-banner-accion">{accion}</div>}
  </div>
);

// ── Tu recorrido en Ribeiro ──────────────────────────────────────────────────
// Cada etapa: qué hace Capital Humano y quién te acompaña. Las etapas sin `items`
// muestran "contenido en preparación" hasta que se carguen.
// Acciones: { label, to }  → ruta interna de la intranet (botón secundario con ícono)
//           { label, href } → link externo / mailto: (botón amarillo)
//           { label }       → todavía sin destino: se muestra deshabilitado
const TALENTO = { area: 'Talento y Desarrollo', responsable: 'Francisco Troncoso' };
const LIQUIDACIONES = { area: 'Liquidaciones y Operaciones de RRHH', responsable: 'Yesica Rodríguez' };
const RELACIONES = { area: 'Relaciones Laborales y Compliance', responsable: 'Carina Fiocchetta' };

const ETAPAS = [
  {
    key: 'elegimos',
    titulo: 'Te elegimos',
    icon: Search,
    bajada: 'Te postulás, tenés entrevistas y recibís una propuesta.',
    items: [
      'Definimos con cada área el perfil que necesita',
      'Llevamos adelante el reclutamiento y la selección',
      'Buscamos que tu experiencia como candidato sea clara y respetuosa',
    ],
    acompanan: [TALENTO],
    acciones: [
      { label: 'Preguntas sobre selección' },
      { label: 'Escribirle a Talento y Desarrollo' },
    ],
  },
  {
    key: 'sumas',
    titulo: 'Te sumás',
    icon: Laptop,
    bajada: 'Tus primeros días: conocer a tu equipo, tu lugar de trabajo y cómo funciona Ribeiro.',
    items: [
      'Te acompañamos en el ingreso y la inducción',
      'Registramos tu información y tu documentación laboral',
      'Te mostramos a quién recurrir para cada cosa',
    ],
    acompanan: [TALENTO, LIQUIDACIONES],
    acciones: [
      { label: 'Ir a Onboarding', to: '/onboarding' },
      { label: 'Conocé al equipo', ancla: 'ch-equipo' },
    ],
  },
  {
    key: 'cobras',
    titulo: 'Cobrás cada mes',
    icon: ReceiptText,
    bajada: 'Tu recibo, tus novedades y cualquier duda sobre tu liquidación.',
    items: [
      'Cerramos las novedades el día 20 de cada mes en la mayoría de las operaciones',
      'Liquidamos los haberes de toda la compañía',
      'Cuidamos la calidad y el cumplimiento de cada proceso',
      'Respondemos tus consultas sobre recibos y novedades',
    ],
    acompanan: [LIQUIDACIONES],
    acciones: [
      { label: 'Asistencia y novedades' },
      { label: 'Tengo una duda con mi sueldo' },
      { label: 'Escribirle a Liquidaciones' },
    ],
  },
  {
    key: 'creces',
    titulo: 'Crecés',
    icon: TrendingUp,
    bajada: 'Aprendés, recibís feedback y encontrás nuevas oportunidades.',
    items: [
      'Diseñamos la capacitación y el desarrollo',
      'Acompañamos la gestión del desempeño',
      'Identificamos talento y pensamos los próximos pasos de cada persona',
    ],
    acompanan: [TALENTO],
    acciones: [
      { label: 'Ir a Mis Cursos', to: '/cursos' },
      { label: 'Pedir una capacitación' },
    ],
  },
  {
    key: 'lideras',
    titulo: 'Liderás',
    icon: Users,
    bajada: 'Tenés un equipo a cargo, con sus búsquedas, su desarrollo y sus desafíos.',
    items: [
      'Te ayudamos a cubrir puestos y a desarrollar a tu equipo',
      'Te asesoramos ante situaciones laborales complejas',
      'Te damos herramientas para acompañar a tu gente',
    ],
    acompanan: [TALENTO, RELACIONES],
    acciones: [
      { label: 'Soy líder: ¿por dónde empiezo?' },
      { label: 'Programa de Liderazgo' },
    ],
  },
  {
    key: 'cuidamos',
    titulo: 'Te cuidamos',
    icon: ShieldCheck,
    bajada: 'Cuando aparece un conflicto o una duda sobre tus derechos y obligaciones.',
    items: [
      'Prevenimos y gestionamos conflictos laborales',
      'Velamos por el cumplimiento de la normativa laboral vigente',
      'Trabajamos con representantes gremiales, delegados y sindicatos',
    ],
    acompanan: [RELACIONES],
    acciones: [
      { label: 'Escribirle a Relaciones Laborales' },
    ],
  },
];

const iniciales = (nombre = '') => nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

const Recorrido = () => {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const ir = (n) => { setDir(n > idx ? 1 : -1); setIdx(n); };
  const etapa = ETAPAS[idx];
  const listo = !!etapa.items?.length;

  return (
    <div className="ch-card ch-rec">
      <ol className="ch-rec-steps" role="tablist" aria-label="Etapas del recorrido">
        {ETAPAS.map((e, i) => (
          <li key={e.key} className={`ch-rec-step${i === idx ? ' active' : ''}${i < idx ? ' done' : ''}`}>
            <button
              type="button"
              role="tab"
              id={`ch-rec-tab-${e.key}`}
              aria-selected={i === idx}
              aria-controls="ch-rec-panel"
              onClick={() => ir(i)}
            >
              <span className="ch-rec-dot"><e.icon size={18} /></span>
              <span className="ch-rec-name">{e.titulo}</span>
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait" initial={false} custom={dir}>
      <motion.div
        key={etapa.key}
        custom={dir}
        initial={{ opacity: 0, x: dir * 40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: dir * -40 }}
        transition={{ duration: 0.3, ease: EASE }}
        id="ch-rec-panel" role="tabpanel" aria-labelledby={`ch-rec-tab-${etapa.key}`} className="ch-rec-panel"
      >
        <div className="ch-rec-info">
          <span className="ch-eyebrow ch-eyebrow--ink">Etapa {idx + 1} de {ETAPAS.length}</span>
          <h4>{etapa.titulo}</h4>
          {listo ? (
            <>
              <p className="ch-rec-bajada">{etapa.bajada}</p>
              <ul className="ch-rec-items">
                {etapa.items.map((t, k) => (
                  <motion.li key={t} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: EASE, delay: 0.1 + k * 0.06 }}>
                    <Check size={16} /> {t}
                  </motion.li>
                ))}
              </ul>
            </>
          ) : (
            <p className="ch-rec-bajada">Estamos preparando el contenido de esta etapa.</p>
          )}
        </div>

        {listo && etapa.acompanan?.length > 0 && (
          <aside className="ch-rec-side" aria-label="Quién te acompaña">
            <span className="ch-rec-side-label">Quién te acompaña</span>
            {etapa.acompanan.map(q => (
              <div key={q.area} className="ch-rec-quien">
                <span className="ch-rec-avatar">{iniciales(q.responsable)}</span>
                <div>
                  <strong>{q.area}</strong>
                  <span>{q.responsable}</span>
                </div>
              </div>
            ))}
            <div className="ch-rec-acciones">
              {etapa.acciones?.map(a => (
                a.to ? (
                  <Link key={a.label} className="ch-btn-sm ghost" to={a.to}><ExternalLink size={15} /> {a.label}</Link>
                ) : a.ancla ? (
                  <button key={a.label} type="button" className="ch-btn-sm" onClick={() => irA(a.ancla)}>{a.label}</button>
                ) : a.href ? (
                  <a key={a.label} className="ch-btn-sm" href={a.href} target={a.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{a.label}</a>
                ) : (
                  <button key={a.label} type="button" className="ch-btn-sm" disabled title="Próximamente">{a.label}</button>
                )
              ))}
            </div>
          </aside>
        )}

        <div className="ch-rec-nav">
          <button type="button" className="ch-btn-sm ghost" disabled={idx === 0} onClick={() => ir(idx - 1)}>Anterior</button>
          <button type="button" className="ch-btn-sm" disabled={idx === ETAPAS.length - 1} onClick={() => ir(idx + 1)}>Siguiente etapa</button>
        </div>
      </motion.div>
      </AnimatePresence>
    </div>
  );
};

// ── ¿Qué te trae hoy? ────────────────────────────────────────────────────────
// Pasos: { titulo, texto, to } → sección de la intranet (botón blanco con ícono)
//        { titulo, texto, ancla } → baja a otra sección de este portal
//        { titulo, texto, href } → link externo / mailto: · sin destino → deshabilitado
const SITUACIONES = [
  {
    key: 'nuevo',
    titulo: 'Soy nuevo/a',
    icon: Laptop,
    pasos: [
      { titulo: 'Hacé tu recorrido de ingreso', texto: 'Encontrás todo lo básico en Onboarding de 360.', to: '/onboarding' },
      { titulo: 'Conocé a Capital Humano', texto: 'Quiénes somos y qué hace cada área.', ancla: 'ch-equipo' },
      { titulo: 'Guardá a quién consultar', texto: 'Una guía rápida por tema.' },
    ],
  },
  {
    key: 'lider',
    titulo: 'Soy líder',
    icon: Users,
    pasos: [
      { titulo: '¿Tenés que sumar personal?', texto: 'Mirá qué tener en cuenta según tu rol y cargá la solicitud.' },
      { titulo: '¿Una situación laboral compleja en tu equipo?', texto: 'Relaciones Laborales y Compliance te asesora.' },
      { titulo: '¿Querés crecer como líder?', texto: 'Conocé el Programa de Liderazgo.' },
    ],
  },
  {
    key: 'sueldo',
    titulo: 'Tengo una duda con mi sueldo',
    icon: ReceiptText,
    pasos: [
      { titulo: 'Revisá las preguntas frecuentes', texto: 'Puede que la respuesta ya esté.' },
      { titulo: 'Escribile a Liquidaciones', texto: 'Indicá el período y el concepto que querés revisar.' },
      { titulo: 'Conocé al equipo de Liquidaciones', texto: 'Quién se ocupa de tu liquidación.', ancla: 'ch-equipo' },
    ],
  },
  {
    key: 'crecer',
    titulo: 'Quiero crecer',
    icon: TrendingUp,
    pasos: [
      { titulo: 'Explorá los cursos', texto: 'Mis Cursos y Explorar, en 360.', to: '/cursos' },
      { titulo: 'Conversá sobre tu desempeño', texto: 'La gestión del desempeño es el punto de partida.' },
      { titulo: 'Pedí una capacitación', texto: 'Contanos qué querés aprender.' },
    ],
  },
];

const BotonIr = ({ to, href, ancla, titulo }) => {
  if (ancla) return <button type="button" className="ch-btn-sm" onClick={() => irA(ancla)} aria-label={`Ir: ${titulo}`}>Ir</button>;
  if (to) return <Link className="ch-btn-sm ghost" to={to} aria-label={`Ir: ${titulo}`}><ExternalLink size={15} /> Ir</Link>;
  if (href) return <a className="ch-btn-sm" href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" aria-label={`Ir: ${titulo}`}>Ir</a>;
  return <button type="button" className="ch-btn-sm" disabled title="Próximamente" aria-label={`Ir: ${titulo} (próximamente)`}>Ir</button>;
};

const QueTeTrae = () => {
  const [sel, setSel] = useState(SITUACIONES[0].key);
  const actual = SITUACIONES.find(x => x.key === sel);
  return (
    <>
      <div className="ch-sit-grid" role="tablist" aria-label="Elegí tu situación">
        {SITUACIONES.map((x, k) => (
          <motion.button
            {...enCascada(k)}
            whileTap={{ scale: 0.97 }}
            key={x.key}
            type="button"
            role="tab"
            id={`ch-sit-tab-${x.key}`}
            aria-selected={sel === x.key}
            aria-controls="ch-sit-panel"
            className={`ch-sit${sel === x.key ? ' active' : ''}`}
            onClick={() => setSel(x.key)}
          >
            <x.icon size={22} strokeWidth={1.75} />
            <span>{x.titulo}</span>
          </motion.button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={actual.key}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.25, ease: EASE }}
        id="ch-sit-panel" role="tabpanel" aria-labelledby={`ch-sit-tab-${actual.key}`} className="ch-card ch-sit-panel"
      >
        <h4>{actual.titulo}: te sugerimos</h4>
        <ol className="ch-sit-pasos">
          {actual.pasos.map((p, i) => (
            <motion.li key={p.titulo} className="ch-sit-paso" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: EASE, delay: 0.08 + i * 0.07 }}>
              <span className="ch-sit-num">{i + 1}</span>
              <div>
                <strong>{p.titulo}</strong>
                <span>{p.texto}</span>
              </div>
              <BotonIr to={p.to} href={p.href} ancla={p.ancla} titulo={p.titulo} />
            </motion.li>
          ))}
        </ol>
      </motion.div>
      </AnimatePresence>
    </>
  );
};

// ── Hacia dónde vamos ────────────────────────────────────────────────────────
const HITOS = [
  { titulo: 'Ordenar', cuando: 'Hoy', texto: 'Nueva estructura con tres áreas, líderes y responsabilidades claras.' },
  { titulo: 'Fortalecer', cuando: 'Próximo paso', texto: 'Procesos más eficientes, información confiable y mejor servicio a cada colaborador.' },
  { titulo: 'Acompañar al negocio', cuando: 'Hacia dónde vamos', texto: 'Consolidarnos como socio estratégico, junto a cada área y cada líder en sus desafíos.' },
];

// ── Nuestro equipo ───────────────────────────────────────────────────────────
const EQUIPO = [
  {
    area: 'Talento y Desarrollo',
    lider: { nombre: 'Francisco Troncoso', puesto: 'Líder de Talento y Desarrollo' },
    personas: [
      { nombre: 'Nazaria Molina Walker', puesto: 'Analista de Talento y Desarrollo' },
    ],
  },
  {
    area: 'Liquidaciones y Operaciones de RRHH',
    lider: { nombre: 'Yesica Rodríguez', puesto: 'Líder de Liquidaciones y Operaciones de RRHH' },
    personas: [
      { nombre: 'Beatriz Astete Gutiérrez', puesto: 'Analista de Liquidaciones' },
      { nombre: 'Rocío Lascano', puesto: 'Analista de Liquidaciones' },
      { nombre: 'Fermín Quiroga', puesto: 'Analista de Liquidaciones' },
      { nombre: 'Marcela Gatica', puesto: 'Analista de Operaciones de RRHH' },
      { nombre: 'Natalia Pereyra', puesto: 'Analista de Operaciones de RRHH' },
      { nombre: 'María de los Ángeles Canonero Birolo *', puesto: 'Administrativa de RRHH' },
      { nombre: 'Silvana Cortes *', puesto: 'Administrativa de RRHH' },
      { nombre: 'Nicolás Rosales *', puesto: 'Administrativo de RRHH' },
    ],
  },
  {
    area: 'Relaciones Laborales y Compliance',
    lider: { nombre: 'Carina Fiocchetta', puesto: 'Líder de Relaciones Laborales y Compliance' },
    personas: [
      { nombre: 'Lara Ribeiro *', puesto: 'Analista de Legales' },
    ],
  },
];
// Gerencia + líderes + integrantes
const TOTAL_EQUIPO = 1 + EQUIPO.reduce((n, a) => n + 1 + a.personas.length, 0);

const Organigrama = () => (
  <div className="ch-card ch-org">
    <div className="ch-org-top">
      <motion.div className="ch-org-gerente" initial={{ opacity: 0, scale: 0.92 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, ease: EASE }}>
        <img src={GERENCIA.foto} alt="" />
        <div>
          <strong>{GERENCIA.nombre}</strong>
          <span>{GERENCIA.cargo}</span>
        </div>
      </motion.div>
    </div>
    <div className="ch-org-areas">
      {EQUIPO.map((a, k) => (
        <motion.div key={a.area} className="ch-org-col" {...enCascada(k, 0.2)}>
          <div className="ch-org-area">
            <strong>{a.area}</strong>
            <span>{a.lider.nombre}</span>
            <span>{a.lider.puesto}</span>
          </div>
          <ul className="ch-org-personas" aria-label={`Integrantes de ${a.area}`}>
            {a.personas.map((p, j) => (
              <motion.li key={p.nombre} {...enCascada(j, 0.35 + k * 0.1)}>
                <span className="ch-org-nombre">{p.nombre}</span>
                <span>{p.puesto}</span>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      ))}
    </div>
  </div>
);

// ── Preguntas frecuentes ─────────────────────────────────────────────────────
const FAQS = [
  {
    q: '¿Qué cambió con la nueva estructura de Capital Humano?',
    a: 'Capital Humano se organiza en tres áreas, cada una con un líder: Talento y Desarrollo, Liquidaciones y Operaciones de RRHH, y Relaciones Laborales y Compliance. El objetivo es clarificar responsabilidades, fortalecer los procesos y brindar un mejor servicio a todo el equipo.',
  },
  {
    q: '¿Quién está a cargo de Capital Humano?',
    a: 'Román Coronel es el Gerente de Capital Humano. El área se organiza en Talento y Desarrollo (Francisco Troncoso), Liquidaciones y Operaciones de RRHH (Yesica Rodríguez) y Relaciones Laborales y Compliance (Carina Fiocchetta).',
  },
  {
    q: 'No sé a qué área corresponde mi consulta. ¿Qué hago?',
    a: 'Usá la guía “¿A quién le consulto?” o escribinos desde Contacto eligiendo “No sé, que lo derive Capital Humano”. Nosotros la hacemos llegar a quien corresponda.',
  },
];

const Faqs = () => {
  const [abiertas, setAbiertas] = useState(() => new Set(FAQS.map((_, i) => i)));
  const toggle = (i) => setAbiertas(prev => {
    const n = new Set(prev);
    if (n.has(i)) n.delete(i); else n.add(i);
    return n;
  });
  return (
    <div className="ch-card ch-faq">
      {FAQS.map((f, i) => {
        const open = abiertas.has(i);
        return (
          <div key={f.q} className="ch-faq-item">
            <button type="button" className="ch-faq-q" aria-expanded={open} aria-controls={`ch-faq-${i}`} onClick={() => toggle(i)}>
              <span>{f.q}</span>
              <motion.span className="ch-faq-icon" animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25, ease: EASE }}>
                {open ? <Minus size={16} /> : <Plus size={16} />}
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  key="a"
                  id={`ch-faq-${i}`}
                  className="ch-faq-wrap"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                >
                  <p className="ch-faq-a">{f.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

// ── Juego: ¿Sabés a quién consultar? ────────────────────────────────────────
// Situaciones del juego: `texto` ya incluye la pregunta; `porque` se muestra al responder.
const AREAS_JUEGO = [
  { area: TALENTO.area, icon: TrendingUp },
  { area: LIQUIDACIONES.area, icon: ReceiptText },
  { area: RELACIONES.area, icon: ShieldCheck },
];
const SITUACIONES_JUEGO = [
  {
    texto: 'Tu líder necesita sumar una persona al equipo. ¿Quién lleva adelante la búsqueda?',
    area: TALENTO.area,
    porque: 'Talento y Desarrollo lidera el reclutamiento y la selección.',
  },
  {
    texto: 'Ves una diferencia en tu recibo de sueldo de este mes. ¿A quién le consultás?',
    area: LIQUIDACIONES.area,
    porque: 'Liquidaciones y Operaciones de RRHH lidera la liquidación de haberes.',
  },
  {
    texto: 'Sos supervisor y tenés una situación con un delegado que no sabés cómo manejar.',
    area: RELACIONES.area,
    porque: 'Relaciones Laborales y Compliance trabaja con delegados y representantes gremiales y asesora a los líderes.',
  },
  {
    texto: 'Querés hacer una capacitación para mejorar en tu puesto.',
    area: TALENTO.area,
    porque: 'Talento y Desarrollo tiene a su cargo el desarrollo y la capacitación.',
  },
  {
    texto: 'Mañana no vas a poder ir a trabajar. ¿Cuánto tiempo tenés para avisar a tu superior inmediato?',
    area: LIQUIDACIONES.area,
    porque: 'Las primeras 2 horas de la jornada. Después presentás la justificación. Es parte de lo que gestiona Liquidaciones y Operaciones de RRHH.',
  },
  {
    texto: 'Necesitás que quede registrado un cambio en tu información personal.',
    area: LIQUIDACIONES.area,
    porque: 'La gestión de la información y las operaciones de RRHH están en Liquidaciones y Operaciones.',
  },
  {
    texto: 'Tenés una duda sobre lo que dice la normativa laboral para tu caso.',
    area: RELACIONES.area,
    porque: 'Relaciones Laborales y Compliance vela por el cumplimiento de la normativa laboral vigente.',
  },
];
const NUMEROS = ['Cero', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];
const CANT_SITUACIONES = NUMEROS[SITUACIONES_JUEGO.length] ?? String(SITUACIONES_JUEGO.length);

const Juego = ({ onCerrar }) => {
  const [i, setI] = useState(0);
  const [elegida, setElegida] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const [fin, setFin] = useState(false);
  const total = SITUACIONES_JUEGO.length;
  const sit = SITUACIONES_JUEGO[i];
  const correcta = elegida === sit?.area;

  const elegir = (area) => {
    if (elegida) return;
    setElegida(area);
    if (area === sit.area) setAciertos(n => n + 1);
  };
  const siguiente = () => {
    if (i + 1 >= total) { setFin(true); return; }
    setI(i + 1);
    setElegida(null);
  };
  const reiniciar = () => { setI(0); setElegida(null); setAciertos(0); setFin(false); };

  if (fin) {
    const msg = aciertos === total
      ? '¡Perfecto! Sabés exactamente a quién recurrir.'
      : aciertos >= total / 2
        ? '¡Muy bien! Ya conocés bastante cómo trabaja Capital Humano.'
        : 'Ahora ya sabés un poco más. Revisá "Nuestro equipo" para tenerlo a mano.';
    return (
      <motion.div className="ch-card ch-juego ch-juego-fin" role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: EASE }}>
        <motion.span className="ch-juego-score" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}>
          {aciertos}/{total}
        </motion.span>
        <motion.h4 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>{msg}</motion.h4>
        <div className="ch-juego-acciones">
          <button type="button" className="ch-btn-sm" onClick={reiniciar}>Jugar de nuevo</button>
          <button type="button" className="ch-btn-sm ghost" onClick={() => irA('ch-equipo')}>Ver el equipo</button>
          <button type="button" className="ch-btn-sm ghost" onClick={onCerrar}>Cerrar</button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="ch-card ch-juego">
      <div className="ch-juego-head">
        <span className="ch-eyebrow ch-eyebrow--ink">Situación {i + 1} de {total}</span>
        <div className="ch-juego-progress" aria-hidden="true"><motion.span initial={false} animate={{ width: `${((i + (elegida ? 1 : 0)) / total) * 100}%` }} transition={{ duration: 0.5, ease: EASE }} /></div>
      </div>
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={i}
        className="ch-juego-body"
        initial={{ opacity: 0, x: 32 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -32 }}
        transition={{ duration: 0.3, ease: EASE }}
      >
      <h4 className="ch-juego-pregunta">{sit.texto}</h4>
      <div className="ch-juego-opciones">
        {AREAS_JUEGO.map(({ area, icon: Icon }) => {
          const estado = !elegida ? '' : area === sit.area ? ' ok' : area === elegida ? ' mal' : '';
          return (
            <motion.button
              key={area}
              type="button"
              className={`ch-juego-op${estado}`}
              onClick={() => elegir(area)}
              disabled={!!elegida}
              aria-pressed={elegida === area}
              whileTap={!elegida ? { scale: 0.98 } : undefined}
              animate={
                estado === ' mal' ? { x: [0, -8, 8, -5, 5, 0] }
                  : estado === ' ok' ? { scale: [1, 1.025, 1] }
                    : { x: 0, scale: 1 }
              }
              transition={{ duration: 0.45, ease: EASE }}
            >
              <Icon size={18} />
              <span>{area}</span>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence>
        {elegida && (
          <motion.div
            key="fb"
            className="ch-juego-fb-wrap"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE, delay: 0.15 }}
          >
            <p className="ch-juego-feedback" role="status">
              {correcta ? '¡Correcto! ' : 'Casi. '}{sit.porque}
            </p>
            <div>
              <button type="button" className="ch-btn-sm" onClick={siguiente}>{i + 1 >= total ? 'Ver resultado' : 'Siguiente'}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </motion.div>
      </AnimatePresence>
    </div>
  );
};

const SeccionJuego = () => {
  const [jugando, setJugando] = useState(false);
  return (
    <motion.section {...REVEAL} id="ch-juego" className="ch-mvv ch-anchor" aria-labelledby="ch-juego-title">
      <Banner
        id="ch-juego-title"
        eyebrow="Juego"
        titulo="¿Sabés a quién consultar?"
        extra={!jugando && (
          <button type="button" className="ch-btn primary ch-juego-start" onClick={() => setJugando(true)}>
            <Star size={17} /> Jugar ahora
          </button>
        )}
      >
        {CANT_SITUACIONES} situaciones de todos los días. Poné a prueba cuánto conocés a Capital Humano.
      </Banner>
      <AnimatePresence>
        {jugando && (
          <motion.div
            key="juego"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            style={{ overflow: 'hidden' }}
          >
            <Juego onCerrar={() => setJugando(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
};

const PortalCapitalHumano = () => (
  <MotionConfig reducedMotion="user">
  <div className="ch">
    {/* ── Hero ── */}
    <motion.section className="ch-hero" aria-labelledby="ch-hero-title" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
      <div className="ch-hero-main">
        <motion.span className="ch-eyebrow" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.15 }}>Capital Humano · Ribeiro</motion.span>
        <motion.h2 id="ch-hero-title" className="ch-hero-title" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.25 }}>
          Las personas hacen Ribeiro. Nosotros las acompañamos.
        </motion.h2>
        <motion.p className="ch-hero-text" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.4 }}>
          Acompañamos a cada colaborador de Ribeiro en todo su recorrido: desde que se postula hasta que lidera
          un equipo. Trabajamos para que cada persona cobre en tiempo y forma, tenga oportunidades para crecer y
          viva relaciones de trabajo claras y justas. <strong>Estamos para acompañarte.</strong>
        </motion.p>
        <motion.div className="ch-hero-actions" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.55 }}>
          <button type="button" className="ch-btn primary" onClick={() => irA('ch-camino')}>
            <Compass size={17} /> Recorré tu camino en Ribeiro
          </button>
          <button type="button" className="ch-btn ghost" onClick={() => irA('ch-que-te-trae')}>
            <HelpCircle size={17} /> ¿Qué te trae hoy?
          </button>
        </motion.div>
      </div>

      <div className="ch-hero-side">
        <div className="ch-stat">
          <Contador valor={700} prefijo="+" />
          <span className="ch-stat-label">personas que acompañamos</span>
          <span className="ch-stat-desc">En Neuquén, Añelo, 25 de Mayo, Santa Rosa y en cada obra.</span>
        </div>
        <Equipo />
      </div>
    </motion.section>

    {/* ── Mensaje de la Gerencia ── */}
    <motion.section {...REVEAL} className="ch-card ch-msg" aria-labelledby="ch-msg-title">
      <header className="ch-msg-head">
        <motion.div className="ch-msg-foto" initial={{ scale: 0.85, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 180, damping: 18, delay: 0.15 }}>
          {GERENCIA.foto
            ? <img src={GERENCIA.foto} alt={GERENCIA.nombre} />
            : <span aria-hidden="true">{GERENCIA.nombre.split(' ').map(p => p[0]).join('')}</span>}
        </motion.div>
        <div className="ch-msg-titulo">
          <div className="ch-msg-eyebrow-row">
            <span className="ch-eyebrow ch-eyebrow--ink">Mensaje de la Gerencia</span>
          </div>
          <h3 id="ch-msg-title">Queremos que Capital Humano sea un socio para cada líder y un apoyo para cada persona de Ribeiro.</h3>
        </div>
      </header>

      <div className="ch-msg-body">
        <div>
          <p>
            Detrás de cada operación de Ribeiro hay personas que todos los días ponen lo mejor de sí: en las bases,
            en las obras y en la oficina. Son ellas las que hacen posible cada proyecto, y nuestro trabajo en Capital
            Humano es acompañarlas.
          </p>
          <p>
            Con ese objetivo, nos organizamos en tres áreas: Talento y Desarrollo, Liquidaciones y Operaciones de
            RRHH, y Relaciones Laborales y Compliance. Cada una tiene un líder y responsabilidades claras, para que
            sepas a quién recurrir y recibas respuestas más ágiles y cercanas.
          </p>
        </div>
        <div>
          <p>
            Sabemos que la confianza se construye en lo cotidiano: en un recibo correcto, en una consulta bien
            respondida, en una oportunidad para crecer, en una conversación a tiempo cuando algo no está bien. Ahí es
            donde queremos estar.
          </p>
          <p>
            Este espacio es una herramienta para eso. Acá vas a encontrar quiénes somos, qué hace cada área y cómo
            contactarnos. Y también es una invitación: queremos escucharte y saber en qué podemos mejorar.
          </p>
          <p>
            Tenemos muchos desafíos por delante, y estoy convencido de que, con el compromiso de todo el equipo, vamos
            a seguir haciendo crecer a Ribeiro y a cada una de las personas que lo forman.
          </p>
        </div>
      </div>

      <footer className="ch-msg-foot">
        <div>
          <strong>{GERENCIA.nombre}</strong>
          <span>{GERENCIA.cargo} · {GERENCIA.fecha}</span>
        </div>
        <span className="ch-msg-firma">Estamos para acompañarte.</span>
      </footer>
    </motion.section>

    {/* ── Misión, visión y valores ── */}
    <motion.section {...REVEAL} className="ch-mvv" aria-labelledby="ch-mvv-title">
      <Banner id="ch-mvv-title" titulo="Misión, visión y valores">
        Lo que somos como equipo y lo que guía cómo trabajamos todos los días.
      </Banner>

      <div className="ch-mv">
        <motion.article className="ch-mv-card dark" {...enCascada(0, 0.1)}>
          <span className="ch-mv-label"><Target size={16} /> Misión</span>
          <p>
            Acompañar a cada persona de Ribeiro en todo su recorrido en la compañía, gestionando con calidad y
            cercanía los procesos que hacen a su vida laboral, y fortaleciendo a los líderes para que sus equipos crezcan.
          </p>
        </motion.article>
        <motion.article className="ch-mv-card" {...enCascada(1, 0.1)}>
          <span className="ch-mv-label"><Compass size={16} /> Visión</span>
          <p>
            Ser un socio estratégico del negocio, reconocido por cada colaborador como un equipo cercano, confiable y
            que impulsa el crecimiento de las personas y de Ribeiro.
          </p>
        </motion.article>
      </div>

      <h4 className="ch-subtitle">Nuestros valores</h4>
      <ul className="ch-valores">
        {VALORES.map(({ icon: Icon, titulo, texto }, k) => (
          <motion.li key={titulo} className="ch-valor" {...enCascada(k)} whileHover={{ y: -4 }}>
            <span className="ch-valor-icon"><Icon size={18} /></span>
            <strong>{titulo}</strong>
            <p>{texto}</p>
          </motion.li>
        ))}
      </ul>
    </motion.section>

    {/* ── Tu recorrido en Ribeiro ── */}
    <motion.section {...REVEAL} id="ch-camino" className="ch-mvv ch-anchor" aria-labelledby="ch-camino-title">
      <Banner id="ch-camino-title" titulo="Tu recorrido en Ribeiro">
        En cada momento de tu vida laboral, Capital Humano está con vos. Tocá cada etapa.
      </Banner>
      <Recorrido />
    </motion.section>

    {/* ── ¿Qué te trae hoy? ── */}
    <motion.section {...REVEAL} id="ch-que-te-trae" className="ch-mvv ch-anchor" aria-labelledby="ch-que-te-trae-title">
      <Banner id="ch-que-te-trae-title" titulo="¿Qué te trae hoy?">
        Elegí tu situación y te mostramos el camino más corto.
      </Banner>
      <QueTeTrae />
    </motion.section>

    {/* ── Hacia dónde vamos ── */}
    <motion.section {...REVEAL} className="ch-mvv" aria-labelledby="ch-rumbo-title">
      <Banner id="ch-rumbo-title" titulo="Hacia dónde vamos">
        Una estructura pensada para acompañar de manera más cercana y eficiente las necesidades del negocio.
      </Banner>
      <div className="ch-card ch-rumbo">
        <p className="ch-rumbo-intro">
          Para seguir fortaleciendo nuestra gestión y avanzar en la mejora continua, Capital Humano se organiza en tres
          áreas, con el objetivo de clarificar responsabilidades, fortalecer nuestros procesos y brindar un mejor
          servicio a todo nuestro equipo.
        </p>
        <ol className="ch-rumbo-hitos">
          {HITOS.map((h, i) => (
            <motion.li key={h.titulo} {...enCascada(i, 0.1)}>
              <motion.span className="ch-rumbo-num" initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.2 + i * 0.15 }}>{i + 1}</motion.span>
              <strong>{h.titulo}</strong>
              <span className="ch-rumbo-cuando">{h.cuando}</span>
              <p>{h.texto}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </motion.section>

    {/* ── Nuestro equipo ── */}
    <motion.section {...REVEAL} id="ch-equipo" className="ch-mvv ch-anchor" aria-labelledby="ch-equipo-title">
      <Banner id="ch-equipo-title" titulo="Nuestro equipo">
        {TOTAL_EQUIPO} personas en tres áreas, con un mismo propósito.
      </Banner>
      <Organigrama />
    </motion.section>

    {/* ── Preguntas frecuentes ── */}
    <motion.section {...REVEAL} className="ch-mvv" aria-labelledby="ch-faq-title">
      <Banner
        id="ch-faq-title"
        titulo="Preguntas frecuentes"
        accion={<Link className="ch-btn-sm" to="/faq">Ver todas</Link>}
      >
        Lo que más nos consultan sobre cómo trabaja el área.
      </Banner>
      <Faqs />
    </motion.section>

    {/* ── Juego ── */}
    <SeccionJuego />
  </div>
  </MotionConfig>
);

export default PortalCapitalHumano;
