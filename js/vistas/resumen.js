import { $, LAYOUT, PLOT, S, chip, esc, fmt, nombreModelo, pct, tabla } from '../nucleo.js';
import { F, pronSel } from '../filtros.js';
import { incidenciaAcumulada, serieCasos, trazasProyeccion } from '../series.js';

export async function vResumen() {
  const s = await serieCasos();
  const top = pronSel(F().h);
  const serie = s.serie;
  const casos = serie.reduce((a, b) => a + (b.casos || 0), 0);
  const inc = incidenciaAcumulada(s);
  const proj = top.reduce((a, b) => a + b.p50, 0), lo = top.reduce((a, b) => a + b.p05, 0), hi = top.reduce((a, b) => a + b.p95, 0);
  const pmax = top.length ? Math.max(...top.map((x) => x.prob_brote ?? 0)) : null;
  const ult = serie.length ? serie[serie.length - 1] : null;
  const ej = S.pron?.ejecucion;
  $('#kpis').innerHTML = [
    ['Casos notificados del período', fmt(casos), `${F().etiqueta} · ${serie.length} semanas`],
    ['Incidencia acumulada', inc.valor === null ? 'sin denominador' : fmt(inc.valor, 1) + ' /100 mil',
      inc.valor === null ? inc.nota : `${fmt(inc.habitantes)} hab. (INEI ${inc.anio})${inc.nota}`],
    ['Última semana con datos', ult ? fmt(ult.casos) : 'sin datos', ult ? ult.semana : ''],
    [`Casos proyectados a ${F().h * 7} días`, top.length ? fmt(proj) : 'sin pronóstico', top.length ? `suma de medianas · rango ${fmt(lo)}–${fmt(hi)}` : ''],
    ['Mayor prob. de superar el umbral', pmax === null ? 'sin pronóstico' : pct(pmax), 'entre los distritos seleccionados'],
    ['Modelo', ej ? (ej.estado_validacion || 'experimental').toUpperCase() : '—', ej ? `${nombreModelo(ej.model_id)} · corte ${ej.corte_datos}` : 'sin corrida vigente'],
  ].map(([t, v, sub]) => `<div class="kpi"><div class="t">${t}</div><div class="v">${v}</div><div class="s">${esc(sub)}</div></div>`).join('');
  Plotly.react('g-resumen', [{ x: serie.map((r) => r.inicio_semana), y: serie.map((r) => r.casos), type: 'bar', name: 'Casos notificados', marker: { color: '#0b4f6c' } }, ...trazasProyeccion()],
    { ...LAYOUT, yaxis: { title: 'casos' } }, PLOT);
  const lista = [...top].sort((a, b) => (b.prob_brote ?? -1) - (a.prob_brote ?? -1)).slice(0, 15);
  $('#t-top').innerHTML = lista.length ? tabla(['Distrito', 'Semana', 'Mediana (IC90)', 'Umbral', 'P(>umbral)', 'Nivel'],
    lista.map((p) => [`${esc(p.distrito)}<br><small>${esc(p.provincia)}</small>`, p.semana_objetivo, `${fmt(p.p50)} (${fmt(p.p05)}–${fmt(p.p95)})`, fmt(p.umbral), pct(p.prob_brote), chip(p.nivel)]))
    : '<p class="nota">Sin pronóstico vigente o sin permiso.</p>';
}
