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
    fillcolor: c, line: { width: 0 }, name: n, hoverinfo: 'skip' });
  return [banda('p95', 'p05', 'rgba(240,138,36,.18)', 'Intervalo 90 %'), banda('p75', 'p25', 'rgba(240,138,36,.35)', 'Intervalo 50 %'),
    { x: fechas, y: v('p50'), mode: 'lines+markers', line: { dash: 'dot', color: '#f08a24' }, marker: { symbol: 'diamond', size: 9 },
      name: 'Proyección experimental (suma de medianas)' }];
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
