import { $, LAYOUT, PLOT, api, fmt, qs, tabla } from '../nucleo.js';
import { F } from '../filtros.js';

export async function vComparacion() {
  const f = F();
  const d = await api('/casos/departamentos?' + qs({ desde: f.desde, hasta: f.hasta }));
  Plotly.react('g-comp', [{ x: d.map((r) => r.departamento), y: d.map((r) => r.incidencia_100k), type: 'bar', marker: { color: '#0b4f6c' },
    text: d.map((r) => fmt(r.incidencia_100k, 1)), textposition: 'outside' }], { ...LAYOUT, yaxis: { title: 'por 100 000 hab.' } }, PLOT);
  $('#t-comp').innerHTML = tabla(['Departamento', 'Casos', 'Población', 'Incidencia'],
    d.map((r) => [r.departamento, fmt(r.casos), r.habitantes ? fmt(r.habitantes) : 'sin denominador', fmt(r.incidencia_100k, 1)]));
  $('#comp-nota').textContent = `Período ${f.etiqueta}. Incidencia = 100 000 × casos / población del INEI del año epidemiológico final del período. ` +
    'Antes de 2018 no hay población oficial por distrito: la incidencia queda vacía.';
}
