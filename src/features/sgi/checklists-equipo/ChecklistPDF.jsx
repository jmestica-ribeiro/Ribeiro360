import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Download } from 'lucide-react';
import { agruparPorSeccion } from './agruparPorSeccion';
import { paginarBloques } from './paginarBloques';
import { TIPOS_EQUIPO } from './tiposEquipo';
import LogoRibeiro from '../../../assets/logo-ribeiro-horizontal.png';
import './ChecklistPDF.css';

const ESTADO_LABELS = { bien: 'BIEN', regular: 'REGULAR', mal: 'MAL', na: 'NA' };

// Alto útil entre el encabezado y el pie (px). Tiene que coincidir con .doc-cuerpo.
const ALTO_CUERPO = 876;
const SEPARACION_BLOQUES = 18;
// Margen por el redondeo de bordes según el zoom de pantalla.
const TOLERANCIA = 12;

function formatDate(d) {
  if (!d) return '—';
  const [y, m, dd] = d.split('-');
  return `${dd}/${m}/${y}`;
}

// Formato de los registros SGI (REG-EQI). Es papel: siempre negro sobre blanco.
const PRINT_STYLES = `
@page { size: A4 portrait; margin: 0; }
.doc, .doc * { box-sizing: border-box; margin: 0; padding: 0; }
.doc { font-family: Verdana, 'DejaVu Sans', Geneva, sans-serif; font-size: 12px; line-height: 15px; color: #000; }

.doc-pagina { position: relative; width: 210mm; height: 297mm; background: #fff; overflow: hidden; }
.doc-encabezado { position: absolute; top: 48px; left: 87px; width: 620px; }
.doc-cuerpo { position: absolute; top: 156px; left: 87px; width: 620px; height: ${ALTO_CUERPO}px; }
.doc-pie { position: absolute; top: 1042px; left: 87px; width: 620px; padding: 0 8px; font-size: 11px; }
.doc-pie-conf { text-align: right; font-style: italic; margin-top: 6px; }

.doc table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.doc td, .doc th {
  border: 1px solid #000; padding: 1px 7px; color: #000; background: #fff;
  font-weight: 400; text-align: left; vertical-align: top; overflow-wrap: anywhere;
}
.doc .doc-encabezado td { font-size: 13px; line-height: 17px; font-weight: 700; text-align: center; vertical-align: middle; }
.doc .doc-encabezado .doc-logo { padding: 2px; }
.doc-logo img { display: block; width: 212px; height: auto; margin: 0 auto; }
.doc .doc-encabezado .doc-titulo { text-transform: uppercase; }

.doc-bloque + .doc-bloque { margin-top: ${SEPARACION_BLOQUES}px; }
.doc-bloque-titulo { font-weight: 700; padding: 0 5px 3px; }
.doc .doc-c { text-align: center; }
.doc .doc-alerta { font-weight: 700; }
.doc .doc-firmas td, .doc .doc-firmas th { height: 37px; }
.doc .doc-lista td { border: none; padding: 0 5px 0 29px; text-indent: -24px; }
.doc-num { display: inline-block; width: 24px; text-indent: 0; }

@media print {
  body { margin: 0; }
  .doc-pagina { break-after: page; }
  .doc-pagina:last-child { break-after: auto; }
}
`;

const RECORDATORIOS = [
  'Realizar la inspección del equipo antes de iniciar la operación.',
  'Registrar cualquier anomalía no contemplada en el presente Check List, deberá describirla en las observaciones.',
  'Queda prohibido pintar los vidrios de la máquina.',
  'Utilizar arrestallamas únicamente en áreas clasificadas o instalaciones en servicio.',
  'Verificar los pernos y seguros de enganche después del cambio de accesorios.',
];

// Cada bloque es una tabla: { id, titulo, cols, encabezado?, filas, clase?, indivisible? }.
// Una celda es un texto o { texto, clase, colSpan }.
function armarBloques(detalle, tipoLabel) {
  const respuestas = [...(detalle.respuestas ?? [])].sort(
    (a, b) => (a.item?.orden ?? 0) - (b.item?.orden ?? 0)
  );
  const lugarYFecha = [detalle.lugar, formatDate(detalle.fecha)].filter(Boolean).join(' - ');
  const operador = detalle.operador?.full_name;

  const bloques = [{
    id: 'info',
    titulo: '1-Información General:',
    cols: ['24%', '76%'],
    filas: [
      ['Operador:', operador || '—'],
      ['Lugar y Fecha:', lugarYFecha],
      ['Equipo:', tipoLabel],
      ['Interno N°:', detalle.interno_nro || '—'],
      // El formulario actual no los pide; solo los traen algunos registros.
      ...(detalle.marca ? [['Marca:', detalle.marca]] : []),
      ...(detalle.modelo ? [['Modelo:', detalle.modelo]] : []),
      ...(detalle.dominio ? [['Dominio:', detalle.dominio]] : []),
      ['Km / Hrs:', detalle.km_hrs || '—'],
    ],
  }];

  agruparPorSeccion(respuestas, r => r.item?.seccion).forEach(({ seccion, elementos }, i) => {
    bloques.push({
      id: `seccion-${i}`,
      titulo: `${i + 2}-${seccion ?? 'Verificaciones'}:`,
      cols: ['45%', '13%', '42%'],
      encabezado: ['Ítem', 'Estado', 'Observaciones'],
      filas: elementos.map(({ elemento: r }) => [
        r.item?.nombre ?? '—',
        {
          texto: ESTADO_LABELS[r.estado] ?? r.estado,
          clase: r.estado === 'mal' || r.estado === 'regular' ? 'doc-alerta' : undefined,
        },
        r.observacion || '',
      ]),
    });
  });

  // Son los recordatorios del registro de la perforadora; no aplican a los demás equipos.
  if (detalle.tipo_equipo === 'perforadora_rotativa') {
    bloques.push({
      id: 'recordatorios',
      titulo: 'Recordatorios:',
      clase: 'doc-lista',
      indivisible: true,
      cols: ['100%'],
      filas: RECORDATORIOS.map((texto, i) => [
        { texto: <><span className="doc-num">{i + 1}-</span>{texto}</> },
      ]),
    });
  }

  bloques.push({
    id: 'responsables',
    titulo: 'Responsables Intervinientes:',
    clase: 'doc-firmas',
    indivisible: true,
    cols: ['18%', '49%', '33%'],
    encabezado: ['Función', { texto: 'Nombre y Apellido', clase: 'doc-c' }, { texto: 'Firma', clase: 'doc-c' }],
    filas: [
      ['Operador', operador || '', ''],
      ['Supervisor', '', ''],
      ['Rt Ribeiro', '', ''],
      [{ texto: `Lugar y Fecha: ${lugarYFecha}`, colSpan: 3 }],
    ],
  });

  return bloques;
}

function Fila({ celdas, como: Celda = 'td' }) {
  return (
    <tr>
      {celdas.map((c, i) => {
        const celda = typeof c === 'string' ? { texto: c } : c;
        return <Celda key={i} className={celda.clase} colSpan={celda.colSpan}>{celda.texto}</Celda>;
      })}
    </tr>
  );
}

function Bloque({ bloque, desde = 0, hasta = bloque.filas.length, continua = false }) {
  return (
    <div className="doc-bloque">
      {!continua && <div className="doc-bloque-titulo">{bloque.titulo}</div>}
      <table className={bloque.clase}>
        <colgroup>{bloque.cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
        {bloque.encabezado && <thead><Fila celdas={bloque.encabezado} como="th" /></thead>}
        <tbody>
          {bloque.filas.slice(desde, hasta).map((celdas, i) => <Fila key={desde + i} celdas={celdas} />)}
        </tbody>
      </table>
    </div>
  );
}

function Encabezado({ registro, tipoLabel, pagina, total }) {
  return (
    <div className="doc-encabezado">
      <table>
        <colgroup>
          <col style={{ width: '24.4%' }} /><col style={{ width: '20.6%' }} />
          <col style={{ width: '27%' }} /><col style={{ width: '28%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={2} rowSpan={2} className="doc-logo"><img src={LogoRibeiro} alt="Ribeiro" /></td>
            <td colSpan={2}>CHECK LIST</td>
          </tr>
          <tr><td>EQUIPOS</td><td>Toda la compañía</td></tr>
          <tr>
            <td>{registro?.codigo ?? 'REG-EQI'}</td>
            <td>Revisión {registro ? `N°${registro.revision}` : '—'}</td>
            <td>{registro?.fecha ?? '—'}</td>
            <td>Página {pagina} de {total}</td>
          </tr>
          <tr><td>Titulo</td><td colSpan={3} className="doc-titulo">{tipoLabel}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

const ChecklistPDF = ({ detalle, tipoLabel, onClose }) => {
  const printRef = useRef(null);
  const medicionRef = useRef(null);
  const [paginas, setPaginas] = useState([]);

  const registro = TIPOS_EQUIPO.find(t => t.key === detalle.tipo_equipo)?.registro;
  const bloques = useMemo(() => armarBloques(detalle, tipoLabel), [detalle, tipoLabel]);

  // El encabezado lleva "Página X de Y": se miden los bloques y se reparten en hojas.
  useLayoutEffect(() => {
    const medidas = [...medicionRef.current.querySelectorAll('.doc-bloque')].map(el => ({
      titulo: el.querySelector('.doc-bloque-titulo').offsetHeight,
      encabezado: el.querySelector('thead')?.offsetHeight ?? 0,
      filas: [...el.querySelectorAll('tbody tr')].map(tr => tr.offsetHeight),
    }));
    setPaginas(paginarBloques(bloques, medidas, ALTO_CUERPO - TOLERANCIA, SEPARACION_BLOQUES));
  }, [bloques]);

  const handlePrint = async () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const clone = printRef.current.cloneNode(true);
    // URL absoluta, para que el logo cargue en la ventana de impresión
    clone.querySelectorAll('img').forEach(img => { img.setAttribute('src', img.src); });

    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <style>${PRINT_STYLES}</style></head><body>${clone.outerHTML}</body></html>`);
    win.document.close();
    win.document.title = `Checklist — ${tipoLabel} · ${detalle.interno_nro ?? ''}`;
    await Promise.all([...win.document.images].map(img => img.decode().catch(() => {})));
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 200);
  };

  return (
    <div className="cheqpdf-overlay" onClick={onClose}>
      <div className="cheqpdf-modal" onClick={e => e.stopPropagation()}>
        <div className="cheqpdf-toolbar">
          <span className="cheqpdf-toolbar-title">Vista previa — {tipoLabel}</span>
          <div className="cheqpdf-toolbar-actions">
            <button className="cheqpdf-btn-print" onClick={handlePrint}>
              <Download size={14} /> Imprimir / Guardar PDF
            </button>
            <button className="cheqpdf-btn-close" onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        <div className="cheqpdf-preview">
          <style>{PRINT_STYLES}</style>

          <div className="cheqpdf-medicion" aria-hidden="true">
            <div ref={medicionRef} className="doc">
              {bloques.map(b => <Bloque key={b.id} bloque={b} />)}
            </div>
          </div>

          <div ref={printRef} className="doc cheqpdf-document">
            {paginas.map((partes, i) => (
              <div className="doc-pagina" key={i}>
                <Encabezado registro={registro} tipoLabel={tipoLabel} pagina={i + 1} total={paginas.length} />
                <div className="doc-cuerpo">
                  {partes.map(p => <Bloque key={p.bloque.id} {...p} />)}
                </div>
                <div className="doc-pie">
                  <div>ESTADO: BIEN | REGULAR | MAL | NA = NO APLICA</div>
                  <div className="doc-pie-conf">Confidencialidad del documento</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChecklistPDF;
