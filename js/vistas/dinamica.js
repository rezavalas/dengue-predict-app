/* V01.3 · Dinámica epidemiológica: Rt, velocidad de transmisión, nowcasting, incertidumbre y evolución de brotes. */
import { $, LAYOUT, PLOT, api, esc, fmt, nombreModelo, pct, tabla } from '../nucleo.js';

let datos = null;
const TIPO_COLOR = { observado: '#0b4f6c', observado_agregado_sala: '#5b8fa8', estimado: '#a0522d' };
const TIPO_TXT = { observado: 'Observado (Datos Abiertos)', observado_agregado_sala: 'Observado agregado (sala CDC-MINSA, digitalizado)', estimado: 'Estimado' };
const TEND_TXT = { crecimiento: 'Crecimiento', descenso: 'Descenso', estable_o_incierta: 'Estable o incierta', informacion_insuficiente: 'Información insuficiente' };

function serieSel(d) {
  const v = $('#d-terr').value;
  if (v.startsWith('u:')) return { nombre: v, filas: d.distritos_series?.[v.slice(2)] || [] };
  return { nombre: v, filas: d.departamentos?.[v] || [] };
}

export async function vDinamica() {
  if (!datos) datos = await api('/dinamica');
  const d = datos;
  if (!d.disponible) { $('#d-nota').textContent = 'La dinámica epidemiológica aparece después de la próxima corrida de «Datos y modelo».'; return; }
  const sel = $('#d-terr');
  if (!sel.options.length) {
    const deps = Object.keys(d.departamentos || {});
    const orden = ['COSTA NORTE', ...deps.filter((x) => x !== 'COSTA NORTE')];
    const nom = Object.fromEntries((d.distritos_ultimo_rt || []).map((x) => [x.ubigeo, `${x.distrito} (${x.provincia})`]));
    sel.innerHTML = orden.map((x) => `<option value="${esc(x)}">${esc(x === 'COSTA NORTE' ? 'COSTA NORTE (4 regiones)' : x)}</option>`).join('') +
      '<optgroup label="Distritos (solo observados, hasta 2025)">' +
      Object.keys(d.distritos_series || {}).map((u) => `<option value="u:${u}">${esc(nom[u] || u)}</option>`).join('') + '</optgroup>';
    sel.onchange = () => dibujar(d);
    $('#d-desde').onchange = () => dibujar(d);
    const esc0 = [...new Set((d.comparacion?.metricas || []).map((x) => x.escenario))];
    $('#d-esc').innerHTML = esc0.map((x) => `<option value="${x}">${{ sin_retraso: 'Sin retraso de notificación', retraso_moderado: 'Retraso moderado (supuesto)', retraso_severo: 'Retraso severo (supuesto)', empirico: 'Retraso empírico (nowcast)' }[x] || x}</option>`).join('');
    if (esc0.includes('sin_retraso')) $('#d-esc').value = 'sin_retraso';
    $('#d-esc').onchange = () => comparacion(d); $('#d-per').onchange = () => comparacion(d);
  }
  dibujar(d);
  nowcast(d);
  distritos(d);
  comparacion(d);
  calidad(d);
}

function dibujar(d) {
  const { nombre, filas: todas } = serieSel(d);
  const desde = $('#d-desde').value + '-01-01';
  const f = todas.filter((x) => x.inicio_semana >= desde);
  const x = f.map((r) => r.inicio_semana);
  const ult = [...todas].reverse().find((r) => !r.provisional && r.rt_p50 !== null) || {};
  const res = (d.resumen_ultima_semana_no_provisional || {})[nombre] || ult;
  $('#d-kpis').innerHTML = [
    ['Semana', res.semana || '—'],
    ['Rt (IC 95 %)', res.rt_p50 != null ? `${fmt(res.rt_p50, 2)} (${fmt(res.rt_lo95, 2)}–${fmt(res.rt_hi95, 2)})` : 'sin datos'],
    ['P(Rt > 1)', res.prob_rt_mayor_1 != null ? pct(res.prob_rt_mayor_1) : 'sin datos'],
    ['Crecimiento semanal', res.r_semanal != null ? `${fmt(res.r_semanal * 100, 0)} %` : 'sin datos'],
    ['Tiempo de duplicación', res.t_duplicacion_dias ? `${fmt(res.t_duplicacion_dias, 0)} días` : '—'],
    ['Tendencia', TEND_TXT[res.tendencia] || '—'],
  ].map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  const gi = d.intervalo_generacion || {};
  $('#d-nota').textContent = `Rt semanal (Cori, ventana de ${d.ventana_semanas || 2} semanas; se informa con ≥ ${d.min_casos_ventana || 10} casos en la ventana). ` +
    `Intervalo de generación del dengue: Gamma con media entre ${gi.media_dias_rango?.[0]} y ${gi.media_dias_rango?.[1]} días. ` +
    'Cada semana usa solo datos hasta esa semana. Experimental: no reemplaza la vigilancia oficial. ' + (d.fuente_casos || '');
  const prov = f.map((r) => r.provisional);
  const v = (c) => f.map((r) => r[c]);
  const banda = (lo, hi, color, nombreB) => [
    { type: 'scatter', mode: 'lines', x, y: v(hi), line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
    { type: 'scatter', mode: 'lines', x, y: v(lo), fill: 'tonexty', fillcolor: color, line: { width: 0 }, name: nombreB, hoverinfo: 'skip' }];
  Plotly.react('g-rt', [...banda('rt_lo95', 'rt_hi95', 'rgba(11,79,108,.15)', 'IC 95 %'), ...banda('rt_lo50', 'rt_hi50', 'rgba(11,79,108,.35)', 'IC 50 %'),
    { type: 'scatter', mode: 'lines+markers', x, y: v('rt_p50'), name: 'Rt (mediana)', line: { color: '#0b4f6c' },
      marker: { size: 5, symbol: prov.map((p) => (p ? 'circle-open' : 'circle')) } }],
  { ...LAYOUT, yaxis: { title: 'Rt', rangemode: 'tozero' }, shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 1, y1: 1, line: { dash: 'dot', color: '#d62828' } }] }, PLOT);
  Plotly.react('g-prt', [{ type: 'bar', x, y: v('prob_rt_mayor_1'), name: 'P(Rt > 1)',
    marker: { color: f.map((r) => (r.prob_rt_mayor_1 >= 0.9 ? '#d62828' : r.prob_rt_mayor_1 <= 0.1 ? '#2e9e44' : '#f2c230')) } }],
  { ...LAYOUT, yaxis: { title: 'Probabilidad', range: [0, 1], tickformat: '.0%' } }, PLOT);
  Plotly.react('g-vel', [
    { type: 'scatter', mode: 'lines', x, y: v('r_semanal'), name: 'Crecimiento semanal r', line: { color: '#0b4f6c' } },
    { type: 'bar', x, y: v('aceleracion'), name: 'Aceleración', marker: { color: 'rgba(240,138,36,.55)' }, yaxis: 'y' },
    { type: 'scatter', mode: 'lines', x, y: v('t_duplicacion_dias'), name: 'Tiempo de duplicación (días)', yaxis: 'y2', line: { color: '#d62828', dash: 'dot' } }],
  { ...LAYOUT, yaxis: { title: 'r por semana (log)' }, yaxis2: { title: 'días', overlaying: 'y', side: 'right', rangemode: 'tozero', showgrid: false } }, PLOT);
  const alza = f.filter((r) => r.cambio_abrupto === 'alza'), caida = f.filter((r) => r.cambio_abrupto === 'caida');
  Plotly.react('g-brotes', [
    { type: 'bar', x, y: v('casos'), name: 'Casos', marker: { color: f.map((r) => (r.provisional ? '#c9d3d9' : TIPO_COLOR[r.tipo_dato] || '#0b4f6c')) },
      text: f.map((r) => TIPO_TXT[r.tipo_dato] || r.tipo_dato), hovertemplate: '%{y} casos · %{text}<extra></extra>' },
    { type: 'scatter', mode: 'markers', x: alza.map((r) => r.inicio_semana), y: alza.map((r) => r.casos), name: 'Cambio abrupto: alza', marker: { symbol: 'triangle-up', size: 11, color: '#d62828' } },
    { type: 'scatter', mode: 'markers', x: caida.map((r) => r.inicio_semana), y: caida.map((r) => r.casos), name: 'Cambio abrupto: caída', marker: { symbol: 'triangle-down', size: 11, color: '#2e9e44' } }],
  { ...LAYOUT, yaxis: { title: 'casos por semana' } }, PLOT);
}

function nowcast(d) {
  const n = d.nowcast || {};
  if (n.estado !== 'activo') {
    Plotly.purge('g-nowcast'); $('#g-nowcast').hidden = true;
    $('#d-nowcast').innerHTML = `<p><b>Módulo inactivo</b> (no se inventan datos): ${esc(n.motivo || 'sin cortes archivados')}</p>` +
      (n.faltantes?.length ? `<p>Qué falta:</p><ul>${n.faltantes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
      `<p class="nota">Cortes archivados: ${esc(Object.entries(n.cortes || {}).map(([k, v]) => `${k}: ${v.length}`).join(' · ') || 'ninguno')}. Modelo: fracción notificada Beta, intensidad Gamma, notificación Poisson (binomial negativa marginal); intervalos de 50, 80, 90 y 95 %; variantes NobBS simplificada y de paseo aleatorio.</p>`;
    return;
  }
  $('#g-nowcast').hidden = false;
  const f = n.nowcast || [];
  const grupos = {}; f.forEach((r) => { const k = r.inicio_semana; (grupos[k] = grupos[k] || []).push(r); });
  const x = Object.keys(grupos).sort();
  const s = (c) => x.map((k) => grupos[k].reduce((a, r) => a + (r[c] || 0), 0));
  Plotly.react('g-nowcast', [
    { type: 'bar', x, y: s('notificados'), name: 'Notificados al corte', marker: { color: '#9aa5ad' } },
    { type: 'scatter', mode: 'lines', x, y: s('nowcast_p975'), line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
    { type: 'scatter', mode: 'lines', x, y: s('nowcast_p025'), fill: 'tonexty', fillcolor: 'rgba(240,138,36,.2)', line: { width: 0 }, name: 'Intervalo 95 % (aprox.)' },
    { type: 'scatter', mode: 'lines+markers', x, y: s('nowcast_p50'), name: 'Nowcast (mediana)', line: { color: '#f08a24' } }],
  { ...LAYOUT, yaxis: { title: 'casos' } }, PLOT);
  const ev = n.evaluacion_retrasos || [];
  $('#d-nowcast').innerHTML = `<p class="nota">Fuente: ${esc(n.fuente)} · variante: ${esc(n.variante_elegida || '')}. ${esc(n.motivo)}</p>` + (ev.length ? tabla(['Variante', 'Semanas de retraso', 'n', 'WIS', 'Error sin nowcast', 'Cobertura 50 %', 'Cobertura 80 %', 'Cobertura 90 %', 'Cobertura 95 %'],
    ev.map((r) => [esc(r.variante), r.semanas_retraso, fmt(r.n), fmt(r.wis, 1), fmt(r.error_sin_nowcast, 1), pct(r.cobertura_50), pct(r.cobertura_80), pct(r.cobertura_90), pct(r.cobertura_95)])) : '');
}

function distritos(d) {
  const f = (d.distritos_ultimo_rt || []).slice(0, 60);
  $('#t-rt-dist').innerHTML = tabla(['Distrito', 'Provincia', 'Departamento', 'Semana', 'Rt (IC 95 %)', 'P(Rt > 1)', 'Tendencia'],
    f.map((x) => [esc(x.distrito), esc(x.provincia), esc(x.departamento), esc(x.semana), `${fmt(x.rt_p50, 2)} (${fmt(x.rt_lo95, 2)}–${fmt(x.rt_hi95, 2)})`, pct(x.prob_rt_mayor_1), TEND_TXT[x.tendencia] || x.tendencia]));
  $('#d-dist-nota').textContent = (f.length ? '' : 'Ningún distrito tuvo casos suficientes (≥ 10 en 2 semanas) en las 12 últimas semanas observadas. ') +
    'Solo casos observados por distrito (Datos Abiertos, hasta 2025-SE53) y solo Rt de las 12 últimas semanas observadas: los casos distritales 2026 son estimados y no se usan para Rt. Ordenados por P(Rt > 1).';
}

function comparacion(d) {
  const c = d.comparacion;
  if (!c) { $('#t-v013').innerHTML = ''; $('#d-v013-nota').textContent = 'La comparación V01.3 aparece después de su corrida.'; return; }
  const esc0 = $('#d-esc').value || 'sin_retraso', per = $('#d-per').value;
  const m = (c.metricas || []).filter((x) => x.escenario === esc0 && x.periodo === per && x.h === 2);
  const ant = Object.fromEntries((c.anticipacion || []).filter((x) => x.escenario === esc0).map((x) => [x.modelo, x]));
  const orden = [c.vigente, ...(c.nuevas || []), 'gbm_M4', 'persistencia', 'estacional'];
  m.sort((a, b) => orden.indexOf(a.modelo) - orden.indexOf(b.modelo));
  $('#t-v013').innerHTML = tabla(['Modelo (14 días)', 'MAE', 'RMSE', 'WAPE', 'WIS', 'WIS / vigente', 'Cob. 50 %', 'Cob. 80 %', 'Cob. 90 %', 'Cob. 95 %', 'Brier', 'AUROC', 'AUPRC', 'Sensib.', 'Especif.', 'VPP', 'Brotes anticipados ≥14 d'],
    m.map((x) => [(x.modelo === c.vigente ? '<b>Vigente</b> · ' : '') + esc(nombreModelo(x.modelo)), fmt(x.mae, 2), fmt(x.rmse, 2), pct(x.wape), fmt(x.wis, 3), fmt(x.wis_relativo_vigente, 3),
      pct(x.cobertura_50), pct(x.cobertura_80), pct(x.cobertura_90), pct(x.cobertura_95), fmt(x.brier, 3), fmt(x.auroc, 3), fmt(x.auprc, 3), pct(x.sensibilidad), pct(x.especificidad), pct(x.vpp), ant[x.modelo] ? pct(ant[x.modelo].anticipados_14d) : '—']));
  const dec = Object.entries(c.decision || {}).map(([k, v]) => `${nombreModelo(k)}: ${v.propuesta}`).join(' · ');
  const par = (c.pareada || []).filter((x) => x.escenario === esc0 && x.periodo === per && x.h === 2)
    .map((x) => `${nombreModelo(x.nueva)}: razón de WIS ${fmt(x.razon, 3)} (IC 95 % ${fmt(x.ic95[0], 3)}–${fmt(x.ic95[1], 3)})`).join(' · ');
  $('#d-v013-nota').textContent = `Validación rolling-origin ${c.anios?.[0]}–${c.anios?.at(-1)}, solo semanas observadas. ${par}. Decisión: ${dec}. ` +
    'El modelo vigente no se reemplaza automáticamente y el modelo congelado del protocolo prospectivo 2027 no cambia. Los escenarios de retraso «moderado» y «severo» son supuestos hasta que el nowcast mida el retraso real.';
}

function calidad(d) {
  const c = d.calidad;
  if (!c) return;
  const u = c.ubigeo || {}, cd = c.cambios_definicion || {}, ex = c.valores_extremos || {}, du = c.duplicados || {};
  const tipos = (c.tipos_de_dato || []).filter((x) => x.anio_epi >= 2024 || x.anio_epi === null);
  $('#t-calidad013').innerHTML = tabla(['Aspecto', 'Resultado'], [
    ['UBIGEO', `${u.distritos} distritos (${Object.entries(u.por_departamento || {}).map(([k, v]) => `${k} ${v}`).join(', ')}); ${u.con_poblacion_oficial_inei} con población oficial del INEI; casos con UBIGEO fuera de la lista: ${(u.ubigeo_de_casos_fuera_de_lista || []).length}`],
    ['Distritos sin casos observados nunca', String((u.distritos_sin_casos_observados_nunca || []).length)],
    ['Distritos creados en el período', (u.distritos_creados_en_el_periodo || []).map((x) => `${x.distrito} (${x.ubigeo}), casos desde ${x.primer_anio_con_casos}`).join('; ')],
    ['Registros idénticos en el archivo crudo', du.registros_identicos_en_crudo ?? 'se cuentan en la próxima descarga'],
    ['Valores extremos marcados para revisión', `${fmt(ex.total)} (${Object.entries(ex.por_tipo || {}).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(', ')})`],
    ['Años sin casos probables publicados', (cd.anios_sin_probables_publicados || []).join(', ')],
    ['Clasificación OMS 2009 (con / sin signos de alarma) desde', cd.primer_anio_clasificacion_oms_2009 ?? '—'],
    ['Fechas de inicio de síntomas / notificación', c.fechas_disponibles?.inicio_sintomas ? 'disponibles' : 'no disponibles en la fuente abierta'],
    ...tipos.map((x) => [`Tipo de dato: ${x.tipo_dato}${x.anio_epi ? ' · ' + x.anio_epi : ''}`, `${x.nivel}${x.casos != null ? ' · ' + fmt(x.casos) + ' casos' : ''}${x.semanas != null ? ' · ' + x.semanas + ' semanas' : ''}${x.nota ? ' · ' + esc(x.nota) : ''}`]),
  ]);
  $('#d-cal-nota').textContent = (cd.nota || '') + ' ' + (c.fechas_disponibles?.nota || '');
}
