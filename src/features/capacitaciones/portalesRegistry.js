// Metadatos de los portales de Explorar (sin componentes): fuente única para Explorar y Admin › Portales.
// La clave es el nombre exacto del departamento (= portales_config.departamento).
// `areas`: departamentos de profiles que acceden por ser “del área” (por defecto, la clave).
export const PORTALES_INFO = [
  { departamento: 'CMASS', titulo: 'Portal de CMASS', descripcion: 'Calidad, Medio Ambiente, Seguridad y Salud Ocupacional.' },
  { departamento: 'Administración', titulo: 'Portal de Administración', descripcion: 'Métricas de facturación, enlaces a AFIP y sistemas ERP.' },
  { departamento: 'Capital Humano', titulo: 'Portal de Capital Humano', descripcion: 'Gestión de personas: búsquedas, beneficios, capacitación y desarrollo.', areas: ['Capital Humano', 'Recursos Humanos', 'RRHH'] },
  { departamento: 'CIO', titulo: 'Portal CIO — Tecnología e Innovación', descripcion: 'Centro Integral de Operaciones: gestión y monitoreo de los trabajos, flota, sistemas y procesos de la compañía.' },
];

/** Departamentos (de profiles) que cuentan como propios de un portal. */
export const areasDePortal = (departamento) =>
  PORTALES_INFO.find(p => p.departamento === departamento)?.areas ?? [departamento];
