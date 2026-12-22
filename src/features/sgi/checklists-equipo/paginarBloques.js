// Reparte bloques (título + tabla) en páginas A4 a partir de alturas ya medidas.
// Un bloque se corta entre filas y sigue en la página siguiente repitiendo el
// encabezado de la tabla; si es `indivisible`, pasa entero a la página siguiente.
//
// medidas[i] = { titulo, encabezado, filas: [alto, ...] } en px, en el orden de `bloques`.
// Devuelve páginas: [[{ bloque, desde, hasta, continua }, ...], ...]
export function paginarBloques(bloques, medidas, altoPagina, separacion) {
  const paginas = [[]];
  let usado = 0;

  const nuevaPagina = () => { paginas.push([]); usado = 0; };

  bloques.forEach((bloque, i) => {
    const { titulo, encabezado, filas } = medidas[i];
    const altoFilas = filas.reduce((a, b) => a + b, 0);
    const minimo = titulo + encabezado + (bloque.indivisible ? altoFilas : (filas[0] ?? 0));

    if (usado > 0) {
      if (usado + separacion + minimo > altoPagina) nuevaPagina();
      else usado += separacion;
    }

    let parte = { bloque, desde: 0, hasta: 0, continua: false };
    paginas.at(-1).push(parte);
    usado += titulo + encabezado;

    filas.forEach((alto, f) => {
      const tieneFilas = parte.hasta > parte.desde;
      if (!bloque.indivisible && tieneFilas && usado + alto > altoPagina) {
        nuevaPagina();
        parte = { bloque, desde: f, hasta: f, continua: true };
        paginas.at(-1).push(parte);
        usado += encabezado;
      }
      parte.hasta = f + 1;
      usado += alto;
    });
  });

  return paginas;
}
