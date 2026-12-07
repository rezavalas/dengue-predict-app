import { $, LAYOUT, PLOT, api, esc, fmt, inicioSemanaEpi, nombreModelo, tabla } from '../nucleo.js';

const NORTE = { '13': 'LA LIBERTAD', '14': 'LAMBAYEQUE', '20': 'PIURA', '24': 'TUMBES' };
const TODOS = 'COSTA NORTE (4 regiones)';
let datos = null;

export async function vProy2027() {
  if (!datos) datos = await api('/real2026');
  const d = datos;
  if (!d.simulacion_2027_departamento) { $('#p27-nota').textContent = 'La proyección 2027 aparece después de la próxima corrida de «Datos y modelo».'; return; }
  const sel = $('#p27-dep');
  if (!sel.options.length) {
    sel.innerHTML = [TODOS, ...Object.values(NORTE)].map((x) => `<option>${esc(x)}</option>`).join('');
    sel.onchange = () => dibujar(d);
  }
  dibujar(d);
  const sim = d.simulacion_2027_departamento.filter((x) => x.anio_epi === 2027);
  const filas = [];
  for (const [cod, nom] of [...Object.entries(NORTE), ['*', TODOS]]) {
    const f = sim.filter((x) => cod === '*' || String(x.cod_dep).padStart(2, '0') === cod);
    const tot = (m, c = 'media') => f.filter((x) => x.modelo === m).reduce((s, x) => s + (x[c] || 0), 0);
    const pico = (m) => { const g = {}; f.filter((x) => x.modelo === m).forEach((x) => { g[x.semana_epi] = (g[x.semana_epi] || 0) + x.media; });
      return Object.entries(g).sort((a, b) => b[1] - a[1])[0]?.[0]; };
    const real26 = d.semanal_norte_2025_2026.filter((x) => x.anio_epi === 2026 && (cod === '*' || String(x.cod_dep).padStart(2, '0') === cod)).reduce((s, x) => s + x.casos, 0);
    filas.push([nom, fmt(real26), fmt(tot('gbm_M2')), 'SE ' + pico('gbm_M2'), fmt(tot('gbm_M3')), 'SE ' + pico('gbm_M3'), fmt(tot('gbm_M2', 'estacional'))]);
  }
  $('#t-p27-dep').innerHTML = tabla(['Departamento', 'Real 2026 (SE 1-47)', 'Proyección 2027 · M2 (meteorológicas)', 'Pico M2', 'Proyección 2027 · M3 (+ El Niño)', 'Pico M3', 'Referencia estacional 2027'], filas);
  const dist = d.simulacion_2027_distritos || [];
  const m3 = Object.fromEntries(dist.filter((x) => x.modelo === 'gbm_M3').map((x) => [x.ubigeo, x]));
  const top = dist.filter((x) => x.modelo === 'gbm_M2').sort((a, b) => b.total - a.total).slice(0, 25);
  $('#t-p27-dist').innerHTML = tabla(['Distrito', 'Provincia', 'Departamento', 'Casos 2027 · M2', 'Semana pico M2', 'Semanas sobre el umbral · M2', 'Casos 2027 · M3', 'Referencia estacional'],
    top.map((x) => [esc(x.distrito), esc(x.provincia), esc(x.departamento), fmt(x.total), 'SE ' + x.semana_pico, fmt(x.semanas_sobre_umbral),
      fmt(m3[x.ubigeo]?.total), fmt(x.estacional)]));
  const p = d.proyeccion_2027 || {};
  $('#p27-nota').textContent = `${p.nota || ''} Casos usados: hasta ${p.corte_casos || '—'} (2026 estimado por distrito a partir de la sala situacional CDC-MINSA). ` +
    'El rango sombreado suma los percentiles 5-95 de los distritos: es aproximado.';
}

function dibujar(d) {
  const dep = $('#p27-dep').value;
  const cod = Object.entries(NORTE).find(([, n]) => n === dep)?.[0];
  const real = d.semanal_norte_2025_2026.filter((x) => !cod || String(x.cod_dep).padStart(2, '0') === cod);
  const r = {}; real.forEach((x) => { const k = inicioSemanaEpi(x.anio_epi, x.semana_epi); r[k] = (r[k] || 0) + x.casos; });
  const kr = Object.keys(r).sort();
  const sim = d.simulacion_2027_departamento.filter((x) => !cod || String(x.cod_dep).padStart(2, '0') === cod);
  const serie = (m, c) => { const o = {}; sim.filter((x) => x.modelo === m).forEach((x) => { const k = String(x.inicio_semana).slice(0, 10); o[k] = (o[k] || 0) + (x[c] || 0); }); return o; };
  const tr = [{ type: 'bar', name: 'Real 2025-2026 (CDC-MINSA)', x: kr, y: kr.map((k) => r[k]), marker: { color: '#c9d3d9' } }];
  const lo = serie('gbm_M2', 'p05_suma'), hi = serie('gbm_M2', 'p95_suma'); const ks = Object.keys(lo).sort();
  tr.push({ type: 'scatter', mode: 'lines', x: ks, y: ks.map((k) => hi[k]), line: { width: 0 }, showlegend: false, hoverinfo: 'skip' });
  tr.push({ type: 'scatter', mode: 'lines', x: ks, y: ks.map((k) => lo[k]), fill: 'tonexty', fillcolor: 'rgba(11,79,108,0.15)', line: { width: 0 }, name: 'Rango aproximado M2' });
  for (const [m, color] of [['gbm_M2', '#0b4f6c'], ['gbm_M3', '#d62828']]) {
    const v = serie(m, 'media'); tr.push({ type: 'scatter', mode: 'lines', name: 'Proyección ' + nombreModelo(m), x: ks, y: ks.map((k) => v[k]), line: { color, width: 2 } });
  }
  const e = serie('gbm_M2', 'estacional');
  tr.push({ type: 'scatter', mode: 'lines', name: 'Referencia estacional', x: ks, y: ks.map((k) => e[k]), line: { color: '#9aa5ad', dash: 'dot' } });
  Plotly.react('g-p27', tr, { ...LAYOUT, xaxis: { type: 'date' }, yaxis: { title: 'casos por semana' },
    shapes: [{ type: 'line', x0: ks[0], x1: ks[0], yref: 'paper', y0: 0, y1: 1, line: { dash: 'dash', color: '#555' } }] }, PLOT);
}
