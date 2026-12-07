import { $, LAYOUT, PLOT, S, UMBRAL_TXT, api, botonesDescarga, fmt, nombreModelo, pct, qs, tabla } from '../nucleo.js';
import { F } from '../filtros.js';

export async function vInvestigacion() {
  const m = S.metricas = await api('/metricas');
  const h = F().h;
  const ev = m.evaluacion;
  if (ev) {
    const r = (m.metricas_horizonte || ev.metricas_horizonte).filter((x) => x.h === h).sort((a, b) => a.wis - b.wis);
    $('#t-metricas').innerHTML = tabla(['Modelo', 'MAE', 'RMSE', 'WIS', 'WIS / persistencia', 'WIS / estacional', 'Cob. 50 %', 'Cob. 90 %', 'Brier', 'AUROC', 'AUPRC'],
      r.map((x) => [(x.modelo === ev.candidato ? '★ ' : '') + nombreModelo(x.modelo), fmt(x.mae, 2), fmt(x.rmse, 1), fmt(x.wis, 2),
        fmt(x.wis_relativo_persistencia, 2), fmt(x.wis_relativo_estacional, 2), pct(x.cobertura_50), pct(x.cobertura_90), fmt(x.brier, 3), fmt(x.auroc, 3), fmt(x.auprc, 3)]));
    $('#i-nota').textContent = `Horizonte ${h * 7} días. Validación por año (${ev.anios_validacion.join(', ')}): cada año se predice con modelos entrenados solo con semanas anteriores. ` +
      `Cociente < 1 = mejor que la referencia. ★ Candidato a 14 días: ${nombreModelo(ev.candidato)}` +
      `${ev.supera_estacional_h2 ? '' : ' (NO supera a la referencia estacional)'}${ev.supera_persistencia_h2 ? '' : ' (NO supera a la persistencia)'}. ` +
      `Estado: ${(ev.estado_validacion || 'experimental').toUpperCase()}.` + (S.estado.simulado ? ' DATOS SIMULADOS.' : '');
    const cu = (m.comparacion_umbrales || ev.comparacion_umbrales || []).filter((x) => x.h === h && x.modelo === ev.candidato);
    $('#t-umbrales').innerHTML = cu.length ? tabla(['Método', 'Frecuencia de brote', 'Sensibilidad', 'Especificidad', 'Brier', 'AUROC', 'Inicios de brote', 'Anticipación media (sem.)', 'Inicios anticipados ≥14 d'],
      cu.map((x) => [(x.metodo === ev.umbral?.metodo ? '★ ' : '') + (UMBRAL_TXT[x.metodo] || x.metodo), pct(x.frecuencia_brote), pct(x.sensibilidad), pct(x.especificidad),
        fmt(x.brier, 3), fmt(x.auroc, 3), fmt(x.inicios_brote), fmt(x.anticipacion_media_semanas, 2), pct(x.inicios_anticipados_14d)])) : '<p class="nota">Sin comparación de umbrales.</p>';
    $('#u-nota').textContent = ev.umbral ? `★ Umbral operativo: ${UMBRAL_TXT[ev.umbral.metodo] || ev.umbral.metodo} de los ${ev.umbral.anios_completos} años epidemiológicos completos anteriores (±${ev.umbral.ventana_semanas} semana), mínimo ${ev.umbral.minimo_casos} casos. Modelo: ${nombreModelo(ev.candidato)}, ${h * 7} días; sensibilidad y especificidad con P ≥ 0,5.` : '';
  } else { $('#t-metricas').innerHTML = '<p class="nota">Sin evaluación.</p>'; }
  if (m.calibracion) {
    const c = m.calibracion.filter((x) => x.h === h);
    const mods = [...new Set(c.map((x) => x.modelo))];
    Plotly.react('g-cal', [{ x: [0, 1], y: [0, 1], mode: 'lines', line: { dash: 'dot', color: '#aaa' }, name: 'Perfecta' },
      ...mods.map((mo) => ({ x: c.filter((x) => x.modelo === mo).map((x) => x.prob_media), y: c.filter((x) => x.modelo === mo).map((x) => x.frecuencia), mode: 'lines+markers', name: mo }))],
    { ...LAYOUT, hovermode: 'closest', xaxis: { title: 'probabilidad pronosticada', range: [0, 1] }, yaxis: { title: 'frecuencia observada', range: [0, 1] } }, PLOT);
  }
  botonesDescarga('#i-desc-met', 'metricas', () => ({}), ['csv', 'xlsx']);
  botonesDescarga('#i-desc-umb', 'umbrales', () => ({}), ['csv', 'xlsx']);
  botonesDescarga('#d-casos', 'casos', () => ({ departamento: F().departamento, desde: F().desde, hasta: F().hasta }));
  botonesDescarga('#d-pron', 'pronosticos', () => ({ departamento: F().departamento, horizonte: F().h }));
  rezagos();
}

async function rezagos() {
  const f = F();
  const r = await api('/investigacion/rezagos?' + qs({ variable: $('#i-var').value, departamento: f.departamento, ubigeo: f.ubigeo }));
  Plotly.react('g-rez', [{ x: r.resultados.map((x) => x.rezago_semanas), y: r.resultados.map((x) => x.spearman), type: 'bar', marker: { color: '#0b4f6c' } }],
    { ...LAYOUT, xaxis: { title: 'rezago (semanas)' }, yaxis: { title: 'Spearman', range: [-1, 1] } }, PLOT);
}

export function enlazarInvestigacion() {
  $('#i-var').onchange = rezagos;
  $('#i-moran').onclick = async () => {
    const f = F();
    const r = await api('/investigacion/moran?' + qs({ desde: f.desde || '2023-01-01', hasta: f.hasta || new Date().toISOString().slice(0, 10) }));
    $('#i-moran-res').innerHTML = `<p>I = <b>${fmt(r.I, 3)}</b> (esperado ${fmt(r.esperado, 3)}), p = ${fmt(r.p_permutacion, 3)} con ${r.n_distritos} distritos. Pesos: ${r.pesos}.</p>`;
  };
}
