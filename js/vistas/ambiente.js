/* V01.4 · Clima y ambiente: pronóstico meteorológico, rezagos climáticos, superficies exposición-rezago-riesgo,
   vulnerabilidad climática, océano, comparación de fuentes e importancia de variables. Todo experimental. */
import { $, LAYOUT, PLOT, api, esc, fmt, nombreModelo, pct, tabla } from '../nucleo.js';

let A = null;
const VAR_TXT = { tmed: 'Temperatura media', hr: 'Humedad relativa', hum_abs: 'Humedad absoluta', pp: 'Precipitación', sequia: 'Sequía (IPE 90 d)',
  radiacion: 'Radiación', tsup: 'Temperatura de superficie', nino12: 'Niño 1+2', nino34: 'Niño 3.4', icen: 'ICEN', oni: 'ONI' };
const GRUPO_TXT = { TEMP: 'Temperatura', HUM: 'Humedad', LLUVIA: 'Lluvia', SEQUIA: 'Sequía', RAD: 'Radiación y superficie', OCE: 'Océano y El Niño', SAT: 'Satélite', clima: 'Todo el clima' };
const EVENTO_TXT = { lluvia_10mm: 'Lluvia semanal ≥ 10 mm', lluvia_sobre_p90: 'Lluvia semanal sobre el p90 local', temperatura_favorable: 'Temperatura en el rango favorable', condicion_favorable: 'Temperatura favorable y HR ≥ 70 %' };
const r3 = (v) => fmt(v, 3);

export async function vAmbiente() {
  if (!A) A = await api('/ambiente');
  if (!A || A.disponible === false) { $('#a-nota').textContent = 'El módulo ambiental aparece después de la próxima corrida de «Ambiente y M7 (V01.4)».'; return; }
  const deps = A.departamentos || {};
  $('#a-nota').textContent = `Generado ${String(A.generado || '').slice(0, 10)}. Todo es EXPERIMENTAL y asociativo: una asociación entre clima y dengue no prueba causalidad. Ninguna variable entra al modelo principal sin mejora fuera de muestra.`;
  pronostico();
  const selD = $('#a-dep'), selV = $('#a-var');
  if (!selD.options.length) {
    const sup = A.dlnm?.superficies || {};
    selD.innerHTML = Object.keys(sup).map((d) => `<option value="${d}">${esc(deps[d] || d)}</option>`).join('');
    const vars = [...new Set(Object.values(sup).flatMap((x) => Object.keys(x)))];
    selV.innerHTML = vars.map((v) => `<option value="${v}">${esc(VAR_TXT[v] || v)}</option>`).join('');
    selD.onchange = superficie; selV.onchange = superficie;
  }
  rezagos(deps);
  superficie();
  vulnerabilidad();
  oceano();
  fuentes();
  importancia();
  umbrales();
}

function pronostico() {
  const P = A.pronostico_meteo || {};
  const ens = P.ensamble_actual || {};
  const el = $('#a-pron');
  let h = '';
  if (ens.estado === 'ok') {
    const filas = (ens.puntos || []).map((r) => [esc(r.ubigeo), esc(nombreModelo(r.modelo) === r.modelo ? (r.modelo === 'gfs025' ? 'GFS ENS' : 'ECMWF ENS') : nombreModelo(r.modelo)), r.inicio_semana, r.miembros,
      pct(r.p_lluvia_10mm), pct(r.p_temperatura_favorable), pct(r.p_condicion_favorable), `${fmt(r.pp_mediana, 0)} (${fmt(r.pp_p10, 0)}–${fmt(r.pp_p90, 0)})`, fmt(r.tmed_mediana, 1), fmt(r.hr_mediana, 0)]);
    h += `<p class="nota">Ensambles emitidos el ${ens.emision}. Probabilidad = fracción de miembros. Rango favorable: ${ens.umbrales?.t_fav?.join('–')} °C; HR ≥ ${ens.umbrales?.hr_favorable} %. ${esc(ens.nota || '')}</p>` +
      tabla(['UBIGEO', 'Modelo', 'Semana', 'Miembros', 'P(lluvia ≥ 10 mm)', 'P(temp. favorable)', 'P(condición favorable)', 'Lluvia mm (p10–p90)', 'T media °C', 'HR %'], filas);
  } else h += '<p class="nota">Aún no hay cosecha de ensambles (se descarga en cada corrida del flujo ambiental).</p>';
  if (P.semanal?.length) {
    h += `<h4>Evaluación con pronósticos ARCHIVADOS (emitidos antes de cada semana; ${P.semanas_evaluadas || '—'} semanas, ${(P.periodo || []).join(' a ')})</h4>` +
      tabla(['Modelo', 'Variable', 'n', 'Sesgo', 'MAE', 'MAE persistencia', 'Correlación', 'Habilidad vs climatología'],
        P.semanal.map((r) => [esc(r.modelo), esc(r.variable), r.n, r3(r.sesgo), r3(r.mae), r3(r.mae_persistencia), r3(r.correlacion), r3(r.habilidad_mae_vs_climatologia)])) +
      tabla(['Modelo', 'Evento', 'n', 'Brier', 'Habilidad Brier vs climatología', 'Frecuencia observada', 'Aciertos'],
        (P.eventos || []).map((r) => [esc(r.modelo), esc(EVENTO_TXT[r.evento] || r.evento), r.n, r3(r.brier), r3(r.habilidad_brier_vs_climatologia), pct(r.frecuencia_observada), pct(r.aciertos)]));
  } else h += '<p class="nota">El archivo de pronósticos emitidos todavía no se ha descargado.</p>';
  h += `<p class="nota">SENAMHI: ${esc(P.senamhi?.motivo || 'no disponible')}. Archivo de pronósticos desde: ${esc(JSON.stringify(P.archivo_desde || {}))}.</p>`;
  el.innerHTML = h;
}

function rezagos(deps) {
  const R = A.dlnm?.resumen || [];
  $('#a-rezagos').innerHTML = R.length ? tabla(['Departamento', 'Variable', 'Rezago de máximo efecto (P90)', 'RR acumulado P90 (IC 95 %)', 'RR acumulado P10', 'Ventana predictiva elegida (sem.)', 'Mejora fuera de muestra 2017-2025', 'IC 95 %'],
    R.map((r) => [esc(deps[r.dep] || r.dep), esc(VAR_TXT[r.variable] || r.variable), r.rezago_max_p90, `${fmt(r.rr_acum_p90, 2)} (${fmt(r.ic95_p90?.[0], 2)}–${fmt(r.ic95_p90?.[1], 2)})`, fmt(r.rr_acum_p10, 2),
      r.L_optimo_predictivo, `${fmt(r.mejora_validacion_pct, 2)} %${r.mejora_significativa ? ' ✔' : ''}`, `${fmt(r.ic95_validacion?.[0], 2)} a ${fmt(r.ic95_validacion?.[1], 2)} %`]))
    : '<p class="nota">Sin resultados DLNM todavía.</p>';
  const Dd = A.dlnm?.distritos?.resumen_por_variable || [];
  $('#a-rezagos-dist').innerHTML = Dd.length ? `<p class="nota">Distritos con ≥ ${A.dlnm.distritos.min_casos} casos (2005-2025): ${A.dlnm.distritos.n}. Efecto lineal × rezago contraído hacia su departamento.</p>` +
    tabla(['Variable', 'Distritos', 'Rezago mediano de máximo efecto', 'Mejora mediana fuera de muestra', '% de distritos que mejoran'],
      Dd.map((r) => [esc(VAR_TXT[r.variable] || r.variable), r.distritos, fmt(r.rezago_mediano, 0), `${fmt(r.mejora_mediana_pct, 2)} %`, `${fmt(r.pct_distritos_que_mejoran, 1)} %`])) : '';
  $('#a-dlnm-nota').textContent = A.dlnm?.nota || '';
}

function superficie() {
  const s = A.dlnm?.superficies?.[$('#a-dep').value]?.[$('#a-var').value];
  if (!s) { Plotly.purge('g-superficie'); Plotly.purge('g-acum'); return; }
  const z = s.rr.map((fila) => fila.map((v) => Math.log(v)));
  Plotly.newPlot('g-superficie', [{ type: 'heatmap', x: s.rezagos, y: s.x, z, colorscale: 'RdBu', reversescale: true, zmid: 0,
    customdata: s.rr, hovertemplate: 'rezago %{x} sem.<br>exposición %{y}<br>RR %{customdata:.3f}<extra></extra>',
    colorbar: { title: 'log RR', len: 0.8 } }],
  { ...LAYOUT, xaxis: { title: 'Rezago (semanas)' }, yaxis: { title: s.etiqueta } }, PLOT);
  Plotly.newPlot('g-acum', [
    { x: s.x, y: s.rr_acum_hi, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
    { x: s.x, y: s.rr_acum_lo, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(11,79,108,.2)', line: { width: 0 }, name: 'IC 95 %' },
    { x: s.x, y: s.rr_acum, mode: 'lines', line: { color: '#0b4f6c', width: 2 }, name: 'RR acumulado (0-' + s.L + ' sem.)' }],
  { ...LAYOUT, yaxis: { title: 'RR acumulado', type: 'log' }, xaxis: { title: s.etiqueta },
    shapes: [{ type: 'line', x0: s.x[0], x1: s.x[s.x.length - 1], y0: 1, y1: 1, line: { dash: 'dot', color: '#888' } }] }, PLOT);
  const p = s.predictivo || {};
  $('#a-sup-nota').textContent = `Referencia: ${s.referencia} (mediana). λ = ${s.lambda}. P90: rezago de máximo efecto ${s.p90?.rezago_max} semanas; rezagos con IC que excluye 1: ${(s.p90?.rezagos_significativos || []).join(', ') || 'ninguno'}. ` +
    `Uso predictivo (clima conocido al emitir, desde ${p.primer_rezago_util} semanas antes de la semana objetivo): ventana elegida ${p.L_optimo} semanas (${p.exposicion}); cambio del puntaje logarítmico en 2017-2025 ${fmt(p.mejora_logver_validacion_pct, 2)} % (IC 95 % ${fmt(p.ic95_validacion?.[0], 2)} a ${fmt(p.ic95_validacion?.[1], 2)} %). Asociación, no causalidad.`;
}

function vulnerabilidad() {
  const V = (A.vulnerabilidad || []).filter((r) => r.indice != null).sort((a, b) => b.indice - a.indice);
  $('#a-vul').innerHTML = V.length ? '<p class="nota">Índice experimental 0-100 (promedio de rangos percentiles de los componentes disponibles, últimos 5 años). El mapa está en la pestaña Mapa → capa «Vulnerabilidad climática». 15 distritos con mayor índice:</p>' +
    tabla(['UBIGEO', 'Índice', 'Idoneidad térmica', '% semanas temp. favorable', '% semanas lluvia ≥ 10 mm', 'Sensibilidad DLNM T', 'Isla de calor MODIS', 'Componentes'],
      V.slice(0, 15).map((r) => [r.ubigeo, fmt(r.indice, 1), fmt(r.idoneidad_termica, 2), fmt(r.pct_semanas_temp_favorable, 1), fmt(r.pct_semanas_lluvia_10mm, 1), fmt(r.sensibilidad_dlnm_temperatura, 2), fmt(r.isla_calor_modis, 1), r.componentes]))
    : '<p class="nota">Sin base ambiental todavía.</p>';
}

function oceano() {
  const O = A.oceano || {};
  const e = O.estado || {};
  $('#a-oce-kpis').innerHTML = [
    ['Semana', e.inicio_semana || '—'], ['Niño 1+2 (anom.)', e.nino12_anom != null ? `${fmt(e.nino12_anom, 2)} °C` : '—'],
    ['Cambio en 4 sem.', e.nino12_anom_cambio4 != null ? `${fmt(e.nino12_anom_cambio4, 2)} °C` : '—'],
    ['TSM costera (anom.)', e.tsm_costa_anom != null ? `${fmt(e.tsm_costa_anom, 2)} °C (${e.tipo_tsm || ''})` : '—'],
    ['ICEN', e.icen != null ? `${fmt(e.icen, 2)} · ${e.icen_categoria || ''} (${e.tipo_icen || ''})` : '—'],
    ['El Niño costero', e.nino_costero ? 'Sí (≥ 3 meses cálidos)' : 'No'],
  ].map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  const S = O.serie || [];
  if (!S.length) { $('#a-oce-nota').textContent = O.estado?.toString?.() === '[object Object]' ? '' : 'Sin datos oceánicos ampliados.'; return; }
  const x = S.map((r) => r.inicio_semana);
  const tr = [['nino12_anom', 'Niño 1+2', '#d62828'], ['nino34_anom', 'Niño 3.4', '#f08a24'], ['tsm_costa_anom', 'TSM costera (OISST, 4 puntos)', '#0b4f6c'], ['icen', 'ICEN (mensual)', '#6a3d9a']]
    .filter(([k]) => S.some((r) => r[k] != null)).map(([k, n, c]) => ({ x, y: S.map((r) => r[k]), name: n, mode: 'lines', line: { color: c, width: k === 'icen' ? 2.5 : 1.5, shape: k === 'icen' ? 'hv' : 'linear' } }));
  const prov = S.filter((r) => r.tipo_tsm === 'provisional');
  if (prov.length) tr.push({ x: prov.map((r) => r.inicio_semana), y: prov.map((r) => r.tsm_costa_anom), mode: 'markers', marker: { symbol: 'circle-open', color: '#0b4f6c' }, name: 'Provisional (OISST preliminar)' });
  Plotly.newPlot('g-oceano', tr, { ...LAYOUT, yaxis: { title: 'Anomalía (°C)' } }, PLOT);
  $('#a-oce-nota').textContent = 'Anomalías respecto de 1991-2020. Tipos: histórico (final, > 12 meses), observado (final reciente), provisional (OISST preliminar, ICEN temporal del ENFEN). ' +
    'Cada valor entra a los modelos solo desde su fecha de publicación. Pronósticos oceánicos: ' + (O.pronostico?.motivo || 'no integrados') + ' Categorías del ICEN según el ENFEN.';
}

function fuentes() {
  const F = A.fuentes || {};
  let h = `<p class="nota">${esc(F.nota || '')}</p>`;
  if (F.era5_vs_power?.length) h += '<h4>ERA5-Land frente a NASA POWER (semanal por distrito)</h4>' + tabla(['Variable', 'Semanas-distrito', 'Diferencia media (ERA5 − POWER)', 'Correlación'], F.era5_vs_power.map((r) => [r.variable, r.semanas_distrito, r3(r.diferencia_media_era5_menos_power), r3(r.correlacion)]));
  if (F.contra_senamhi?.length) h += '<h4>Frente a estaciones del SENAMHI (solo métricas agregadas)</h4>' + tabla(['Fuente', 'Variable', 'Estaciones', 'Sesgo mediano', 'MAE mediano', 'Correlación mediana'], F.contra_senamhi.map((r) => [esc(r.fuente), r.variable, r.estaciones, r3(r.sesgo_mediano), r3(r.mae_mediano), r3(r.correlacion_mediana)]));
  if (A.satelite?.length) h += '<h4>Sensores remotos: resolución, frecuencia, cobertura y limitaciones</h4>' + tabla(['Producto', 'Resolución', 'Frecuencia', 'Meses con dato', 'Distritos', 'Período', 'Cobertura despejada media', 'Limitaciones'],
    A.satelite.map((r) => [esc(r.coleccion), esc(r.resolucion), esc(r.frecuencia), r.meses_con_dato, r.distritos_con_dato, `${r.primer_mes || '—'} a ${r.ultimo_mes || '—'}`, r.cobertura_media_despejada != null ? pct(r.cobertura_media_despejada) : '—', esc(r.limitaciones)]));
  $('#a-fuentes').innerHTML = h;
}

function importancia() {
  const I = A.importancia || {};
  const ab = (I.ablacion_m7 || []).filter((r) => r.h === 2);
  if (ab.length) {
    Plotly.newPlot('g-importancia', [{ type: 'bar', orientation: 'h', y: ab.map((r) => GRUPO_TXT[r.grupo] || r.grupo), x: ab.map((r) => (r.razon - 1) * 100),
      error_x: { type: 'data', symmetric: false, array: ab.map((r) => (r.ic95[1] - r.razon) * 100), arrayminus: ab.map((r) => (r.razon - r.ic95[0]) * 100) },
      marker: { color: ab.map((r) => (r.ic95[0] > 1 ? '#2e9e44' : r.ic95[1] < 1 ? '#d62828' : '#9aa5ad')) },
      hovertemplate: '%{y}: %{x:.2f} %<extra></extra>' }],
    { ...LAYOUT, margin: { ...LAYOUT.margin, l: 170 }, xaxis: { title: 'Cambio del WIS al QUITAR el grupo (%, h = 14 días)' } }, PLOT);
  } else Plotly.purge('g-importancia');
  const dec = I.decision || {};
  const par = (I.pareada || []).filter((r) => r.h === 2);
  $('#a-importancia').innerHTML = `<p class="nota">${esc(I.regla || '')} Verde: quitar el grupo empeora (aporta); rojo: quitarlo mejora; gris: sin diferencia demostrable (IC 95 % por bootstrap de semanas).</p>` +
    (par.length ? tabla(['Modelo', 'Razón de WIS vs vigente (h = 14 d)', 'IC 95 %', 'P(mejora)', 'Propuesta'], par.map((r) => [esc(nombreModelo(r.nueva)), fmt(r.razon, 3), `${fmt(r.ic95[0], 3)}–${fmt(r.ic95[1], 3)}`, pct(r.p_mejora), esc(dec[r.nueva]?.propuesta || '')])) : '');
}

function umbrales() {
  const U = A.umbrales || {};
  if (!U.literatura) { $('#a-umbrales').innerHTML = ''; return; }
  const L = U.literatura, Us = U.usados || {};
  $('#a-umbrales').innerHTML = tabla(['Umbral', 'Literatura', 'Calibrado (≤ 2016)', 'Origen'], [
    ['Temperatura favorable (°C)', `${L.t_fav_min}–${L.t_fav_max}`, Us.t_fav_min != null ? `${Us.t_fav_min}–${Us.t_fav_max}` : 'igual', esc(L.origen?.t_fav)],
    ['Base de grados-día (°C)', L.tbase_grados_dia, Us.tbase_grados_dia ?? 'igual', esc(L.origen?.tbase_grados_dia)],
    ['Día húmedo (mm)', L.pp_dia_humedo, Us.pp_dia_humedo ?? 'igual', esc(L.origen?.pp_dia_humedo)],
    ['Índice de calor extremo (°C)', L.ic_extremo, '—', esc(L.origen?.ic_extremo)]]) + `<p class="nota">${esc(U.nota || '')}</p>`;
}
