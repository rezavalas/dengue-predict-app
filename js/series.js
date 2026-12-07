/* Series de casos y trazas de la proyección, compartidas por Resumen y Evolución. */
import { S, api, inicioSemanaEpi, qs } from './nucleo.js';
import { F, pronSel, seleccion } from './filtros.js';

export async function serieCasos() {
  const f = F();
  return api('/casos?' + qs({ departamento: f.departamento, provincia: f.provincia, ubigeo: f.ubigeo || seleccion().join(','),
    desde: f.desde, hasta: f.hasta, clasificacion: f.clasificacion }));
}

export function trazasProyeccion() {
  const p = pronSel();
  const corte = S.pron?.ejecucion?.corte_datos;
  if (!p.length || (F().hasta && corte && F().hasta < corte)) return [];   // período elegido termina antes del corte
  const porH = {};
  p.forEach((x) => { const k = x.horizonte; (porH[k] ||= { s: x.semana_objetivo, p05: 0, p25: 0, p50: 0, p75: 0, p95: 0 });
    ['p05', 'p25', 'p50', 'p75', 'p95'].forEach((q) => { porH[k][q] += x[q]; }); });
  const ks = Object.keys(porH).sort();
  const fechas = ks.map((k) => (porH[k].s.includes('-SE') ? inicioSemanaEpi(porH[k].s) : porH[k].s));
  const v = (q) => ks.map((k) => porH[k][q]);
  const banda = (a, b, c, n) => ({ x: fechas.concat([...fechas].reverse()), y: v(a).concat(v(b).reverse()), fill: 'toself',
    fillcolor: c, line: { width: 0 }, mode: 'lines', name: n, hoverinfo: 'skip' });
  return [banda('p95', 'p05', 'rgba(240,138,36,.18)', 'Intervalo 90 %'), banda('p75', 'p25', 'rgba(240,138,36,.35)', 'Intervalo 50 %'),
    { x: fechas, y: v('p50'), mode: 'lines+markers', line: { dash: 'dot', color: '#f08a24' }, marker: { symbol: 'diamond', size: 9 },
      name: 'Proyección experimental (suma de medianas)' }];
}

export const COLOR_TIPO = { observado: '#0b4f6c', estimado: '#b5651d', sin_dato: '#bbb' };
export const NOMBRE_TIPO = { observado: 'Observados (notificados por distrito)', estimado: 'Estimados por distrito (2026)',
  sin_dato: 'Sin dato (no es cero)', simulado: 'Simulados (modelo sin ver el año)', pronosticado: 'Pronosticados (experimental)' };

/** Una traza por tipo de dato (observado / estimado), con huecos donde la semana es de otro tipo o no tiene dato. */
export function trazasPorTipo(serie, campo = 'casos', extra = {}) {
  const tipos = [...new Set(serie.map((r) => r.tipo_dato || 'observado'))].filter((t) => t !== 'sin_dato');
  return tipos.map((t) => ({ x: serie.map((r) => r.inicio_semana), y: serie.map((r) => ((r.tipo_dato || 'observado') === t ? r[campo] : null)),
    name: `Casos ${NOMBRE_TIPO[t].charAt(0).toLowerCase() + NOMBRE_TIPO[t].slice(1)}`, line: { color: COLOR_TIPO[t], dash: t === 'estimado' ? 'dash' : 'solid' },
    marker: { color: COLOR_TIPO[t] }, connectgaps: false, ...extra }));
}

/** Banda gris para las semanas sin dato (después del último corte). */
export function sombraSinDato(serie) {
  const sd = serie.filter((r) => r.tipo_dato === 'sin_dato');
  if (!sd.length) return [];
  return [{ type: 'rect', xref: 'x', yref: 'paper', x0: sd[0].inicio_semana, x1: sd[sd.length - 1].inicio_semana, y0: 0, y1: 1,
    fillcolor: 'rgba(180,180,180,.18)', line: { width: 0 } }];
}

/** Incidencia acumulada del período con la población INEI del último año con denominador. */
export function incidenciaAcumulada(s) {
  const conDen = s.serie.filter((r) => r.habitantes);
  if (!conDen.length) return { valor: null, nota: 'sin población oficial para el período' };
  const casos = conDen.reduce((a, b) => a + (b.casos || 0), 0);
  const ult = conDen[conDen.length - 1];
  const parcial = conDen.length < s.serie.length ? ' · solo semanas con denominador' : '';
  return { valor: casos / ult.habitantes * 1e5, habitantes: ult.habitantes, anio: ult.anio_epi, nota: parcial };
}
