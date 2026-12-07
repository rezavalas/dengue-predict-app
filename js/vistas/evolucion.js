import { $, LAYOUT, PLOT, S, api, fmt, inicioSemanaEpi, nombreModelo } from '../nucleo.js';
import { F } from '../filtros.js';
import { serieCasos, sombraSinDato, trazasPorTipo, trazasProyeccion } from '../series.js';

export async function vEvolucion() {
  const s = await serieCasos();
  const serie = s.serie;
  const tr = [...trazasPorTipo(serie, 'casos', { mode: 'lines' }),
    { x: serie.map((r) => r.inicio_semana), y: serie.map((r) => r.incidencia_100k), mode: 'lines', name: 'Incidencia /100 mil (INEI del año)', yaxis: 'y2', line: { color: '#01baef', width: 1 } },
    ...trazasProyeccion()];
  const corte = S.pron?.ejecucion?.corte_datos;
  const shapes = [...(corte ? [{ type: 'line', x0: corte, x1: corte, yref: 'paper', y0: 0, y1: 1, line: { dash: 'dash', color: '#888' } }] : []), ...sombraSinDato(serie)];
  Plotly.react('g-evolucion', tr, { ...LAYOUT, shapes, yaxis: { title: 'casos' }, yaxis2: { overlaying: 'y', side: 'right', title: '/100 mil', showgrid: false } }, PLOT);
  const est = s.casos_estimados;
  $('#e-den').textContent = [s.nota_denominador, est ? `Línea discontinua marrón: casos ${est.desde} a ${est.hasta} ESTIMADOS por distrito (${est.fuente}); el total departamental es oficial.` : '',
    serie.some((r) => r.tipo_dato === 'sin_dato') ? 'Zona gris: semanas sin dato publicado (no son cero).' : '', 'Naranja: pronóstico experimental.'].filter(Boolean).join(' ');
  // Historial de pronósticos emitidos: solo con un distrito elegido.
  const u = F().ubigeo;
  $('#e-historial').hidden = !u || !S.pron;
  if (!u || !S.pron) return;
  const h = await api(`/pronosticos/historial?ubigeo=${u}&horizonte=${F().h}`);
  const runs = [...new Set(h.map((x) => x.run_id))];
  const obs = h.filter((x) => x.observado !== null && x.observado !== undefined);
  Plotly.react('g-historial', [
    ...runs.map((r) => { const d = h.filter((x) => x.run_id === r); return { x: d.map((x) => inicioSemanaEpi(x.semana_objetivo)), y: d.map((x) => x.p50),
      error_y: { type: 'data', symmetric: false, array: d.map((x) => x.p95 - x.p50), arrayminus: d.map((x) => x.p50 - x.p05), thickness: 1 },
      mode: 'markers', name: `${d[0].fecha_emision} · ${nombreModelo(d[0].model_id)} (${d[0].estado_validacion})` }; }),
    { x: obs.map((x) => inicioSemanaEpi(x.semana_objetivo)), y: obs.map((x) => x.observado), mode: 'markers', marker: { symbol: 'x', color: '#000' }, name: 'Observado' },
  ], { ...LAYOUT, yaxis: { title: 'casos' } }, PLOT);
  $('#e-hist-nota').textContent = `${runs.length} corrida(s) guardada(s) a ${F().h * 7} días. Mediana e intervalo de 90 %; × = casos notificados después. ` +
    (h.length ? `Último umbral: ${fmt(h[h.length - 1].umbral)} casos.` : '');
}
