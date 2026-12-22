// `registro`: datos del formulario SGI controlado que van en el encabezado del PDF.
// Sin él, el PDF sale con el código, la revisión y la fecha sin completar.
export const TIPOS_EQUIPO = [
  { key: 'topadora',                  label: 'Topadora' },
  { key: 'cargadora',                 label: 'Cargadora' },
  { key: 'retropala',                 label: 'Retropala' },
  { key: 'excavadora',                label: 'Excavadora' },
  { key: 'motoniveladora',            label: 'Motoniveladora' },
  { key: 'vibro_compactador',         label: 'Vibro Compactador' },
  { key: 'perforadora_rotativa',      label: 'Perforadora Rotativa',
    registro: { codigo: 'REG-EQI-001', revision: 0, fecha: '05/11/2026' } },
  { key: 'camioneta',                 label: 'Camioneta' },
  { key: 'camion',                    label: 'Camión' },
  { key: 'control_equipo_enganchado', label: 'Control de Equipo Enganchado' },
];
