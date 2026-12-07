import { $, LAYOUT, PLOT, esc, fmt, nombreModelo, tabla } from '../nucleo.js';

const NORTE = ['LA LIBERTAD', 'LAMBAYEQUE', 'PIURA', 'TUMBES'];
const TODOS = 'COSTA NORTE (4 regiones)';
const COLORES = { gbm_M2: '#0b4f6c', gbm_M3: '#d62828', estacional: '#9aa5ad' };
let datos = null;

export async function vReal2026() {
  if (!datos) datos = await (await import('../nucleo.js')).api('/real2026');
  const d = datos;
  if (!d.disponible) { $('#r26-nota').textContent = 'Aún no se cargaron los datos 2026 del CDC-MINSA.'; return; }
  const sel = $('#r26-dep');
  if (!sel.options.length) {
    sel.innerHTML = [TODOS, ...NORTE].map((x) => `<option>${esc(x)}</option>`).join('');
    sel.onchange = () => dibujar(d);
  }
  dibujar(d);
  const reg = d.departamentos_2026.filter((x) => NORTE.includes(x.departamento));
  $('#t-r26-dep').innerHTML = tabla(['Departamento', 'Casos 2026', 'Incidencia /100 mil', 'Confirmados', 'Probables', 'Con signos de alarma', 'Graves', 'Defunciones', 'Letalidad %'],
    reg.map((x) => [x.departamento, fmt(x.casos), fmt(x.incidencia_100mil_hab, 1), fmt(x.casos_confirmado), fmt(x.casos_probable),
      fmt(x.casos_dengue_con_signos_de_alarma), fmt(x.casos_dengue_grave), fmt(x.defunciones), fmt(x.letalidad, 2)]));
  const an = d.anuales_departamentos.filter((x) => NORTE.includes(x.departamento));
  const anios = [2021, 2022, 2023, 2024, 2025, 2026];
  $('#t-r26-anual').innerHTML = tabla(['Departamento', ...anios.map((a) => a + (a === 2026 ? ' (SE 47)' : ''))],
    an.map((x) => [x.departamento, ...anios.map((a) => fmt(x['total_' + a]))]));
  const ind = d.indicadores_peru;
  $('#t-r26-peru').innerHTML = tabla(['Perú', ...anios], ind.map((x) => [esc(x.indicador), ...anios.map((a) => fmt(x[a], x.indicador.match(/Tasa|Letalidad/) ? 2 : 0))]));
  const m = (d.comparacion_2026_metricas_departamento || []);
  $('#t-r26-met').innerHTML = m.length ? tabla(['Departamento', 'Modelo', 'Real SE1-47', 'Simulado', 'Simulado / real', 'Correlación semanal', 'Semana pico real', 'Semana pico simulada', 'Crecimiento últimas 8 sem. real', 'Crecimiento simulado'],
    m.map((x) => [esc(x.departamento), x.modelo === 'estacional' ? 'Referencia estacional' : nombreModelo(x.modelo), fmt(x.real_total), fmt(x.simulado_total),
      fmt(x.razon_total, 2), fmt(x.correlacion, 2), x.semana_pico_real, x.semana_pico_simulado, '×' + fmt(x.crecimiento_real_ult8, 1), '×' + fmt(x.crecimiento_sim_ult8, 1)]))
    : '<p class="nota">La comparación aparece después de la próxima corrida de «Datos y modelo».</p>';
  const s = d.simulacion || {};
  $('#r26-nota').textContent = `Real: ${d.fuente.fuente}, corte ${d.fuente.corte}; la serie semanal se ${d.fuente.semanal}. ` +
    `Simulado: ${s.nota || 'simulación libre de 2026'} Casos de entrenamiento hasta ${s.corte_casos || '2025'}; clima hasta ${s.clima_hasta || '—'}.`;
}

function dibujar(d) {
  const dep = $('#r26-dep').value;
  const real = d.semanal_norte_2025_2026.filter((x) => x.anio_epi === 2026 && (dep === TODOS || x.departamento === dep));
  const comp = (d.comparacion_2026_semanal_departamento || []).filter((x) => dep === TODOS || x.departamento === dep);
  const suma = (filas, col) => { const o = {}; filas.forEach((x) => { o[x.semana_epi] = (o[x.semana_epi] || 0) + (x[col] || 0); }); return o; };
  const r = suma(real, 'casos'); const sem = Object.keys(r).map(Number).sort((a, b) => a - b);
  const tr = [{ type: 'bar', name: 'Real 2026 (CDC-MINSA)', x: sem, y: sem.map((w) => r[w]), marker: { color: '#c9d3d9' } }];
  for (const c of ['gbm_M2', 'gbm_M3', 'estacional']) {
    if (!comp.length || !(c in comp[0])) continue;
    const v = suma(comp, c); const ws = Object.keys(v).map(Number).sort((a, b) => a - b);
    tr.push({ type: 'scatter', mode: 'lines', name: c === 'estacional' ? 'Referencia estacional' : 'Simulado ' + nombreModelo(c), x: ws, y: ws.map((w) => v[w]),
      line: { color: COLORES[c], width: 2, dash: c === 'estacional' ? 'dot' : 'solid' } });
  }
  Plotly.react('g-r26', tr, { ...LAYOUT, xaxis: { title: 'Semana epidemiológica 2026' }, yaxis: { title: 'casos por semana' } }, PLOT);
}
