import { $, LAYOUT, PLOT, S, UMBRAL_TXT, api, botonesDescarga, esc, fmt, nombreModelo, pct, qs, tabla } from '../nucleo.js';
import { F } from '../filtros.js';

export async function vInvestigacion() {
  const m = S.metricas = await api('/metricas');
  const h = F().h;
  const ev = m.evaluacion;
  if (ev) {
    const r = (m.metricas_horizonte || ev.metricas_horizonte).filter((x) => x.h === h).sort((a, b) => a.wis - b.wis);
    const act = (x, n) => (x[`cobertura_${n}_activos`] === undefined ? pct(x[`cobertura_${n}`]) : `${pct(x[`cobertura_${n}_activos`])}<br><small>antes ${pct(x[`cobertura_${n}_activos_orig`])}</small>`);
    $('#t-metricas').innerHTML = tabla(['Modelo', 'MAE', 'WIS', 'WIS / persistencia', 'WIS / estacional', 'Cob. 50 % (meta 50 %)', 'Cob. 90 % (meta 90 %)', 'Brier', 'AUROC', 'AUPRC'],
      r.map((x) => [(x.modelo === ev.candidato ? '★ ' : '') + nombreModelo(x.modelo), fmt(x.mae, 2), fmt(x.wis, 2),
        fmt(x.wis_relativo_persistencia, 2), fmt(x.wis_relativo_estacional, 2), act(x, 50), act(x, 90), fmt(x.brier, 3), fmt(x.auroc, 3), fmt(x.auprc, 3)]));
    const conEst = (m.metricas_horizonte_con_estimados_2026 || []).filter((x) => x.h === h && x.modelo === ev.candidato)[0];
    const principal = r.filter((x) => x.modelo === ev.candidato)[0];
    $('#i-nota').textContent = (ev.metricas_principales ? `Métricas principales: ${ev.metricas_principales}` +
      (ev.filas_excluidas_estimadas ? ` (${fmt(ev.filas_excluidas_estimadas)} predicciones de semanas 2026 estimadas fuera)` : '') +
      (conEst && principal ? `; con ellas, el WIS del candidato sería ${fmt(conEst.wis, 2)} en vez de ${fmt(principal.wis, 2)}` : '') + '. ' : '') +
      (principal?.cobertura_50_activos !== undefined ? 'Cobertura medida en distritos-semana con mediana ≥ 1 caso (los ceros seguros inflan la cobertura); intervalos recalibrados con CQR usando solo años anteriores. ' : '') +
      `Horizonte ${h * 7} días desde la emisión. Validación por año (${ev.anios_validacion.join(', ')}): cada año se predice con modelos entrenados solo con semanas anteriores. ` +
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
  rezagos().catch(() => {});
  rezagosDep();
  desagregado();
  estudiosV012();
  const a = m.auditoria_indices_oceanicos;
  $('#t-auditoria').innerHTML = a ? tabla(['Índice', 'Último período', 'Disponible desde', 'Días del período al uso', 'Usos antes de publicarse'],
    Object.entries(a.indices).map(([k, v]) => [k === 'semanal' ? 'Niño 1+2 y 3.4 semanales' : k.toUpperCase(), v.ultimo_periodo, v.ultima_disponibilidad,
      v.dias_desde_periodo_al_usarlo ? `${v.dias_desde_periodo_al_usarlo.min}–${v.dias_desde_periodo_al_usarlo.max}` : '—', v.violaciones === 0 ? '0 ✓' : `<b>${v.violaciones}</b>`]))
    : '<p class="nota">Sin auditoría.</p>';
  const ef = a?.disponibilidad_efectiva;
  if (ef) $('#t-auditoria').innerHTML += `<p class="nota">Disponibilidad efectiva (registro de descargas): ${ef.cosechas} cosecha(s); ` +
    `períodos que la regla daba por publicados antes de estar en el archivo: <b>${ef.total_anticipadas}</b>` +
    (ef.icen_temporal_enfen?.length ? `; ICEN temporal ENFEN emitido ${ef.icen_temporal_enfen.map((x) => `${x.mes}: ${x.emitido}`).join(', ')}` : '') + `. ${ef.nota}</p>`;
  $('#i-aud-nota').textContent = a ? Object.values(a.reglas).filter((v, i, arr) => arr.findIndex((w) => w.fuente === v.fuente) === i).map((v) => `${v.fuente}: ${v.regla}.`).join(' ') +
    ' Cada pronóstico usa solo el último valor publicado ANTES del inicio de su semana de emisión.' : '';
  const c = (m.completitud_datos || []).filter((x) => x.anio >= 2020);
  const nd = { 13: 'La Libertad', 14: 'Lambayeque', 20: 'Piura', 24: 'Tumbes' };
  $('#t-completitud').innerHTML = c.length ? tabla(['Departamento', 'Año', 'Observadas', 'de ellas cero notificado', 'Estimadas', 'Sin dato (casos)', 'Sin dato (clima)'],
    c.map((x) => [nd[+x.cod_dep] || x.cod_dep, x.anio, fmt(x.celdas_observadas), fmt(x.celdas_cero_notificado), fmt(x.celdas_estimadas), fmt(x.celdas_sin_dato_casos), fmt(x.celdas_sin_dato_clima)])) : '<p class="nota">Sin tabla de completitud.</p>';
}

function rezagosDep() {
  const r = (S.metricas?.rezagos_clima_departamento || []).filter((x) => x.variable === $('#i-rvar').value && x.serie === $('#i-rserie').value);
  if (!r.length) { Plotly.purge('g-rezdep'); $('#i-rez-nota').textContent = 'Sin datos para esta variable (la temperatura de superficie llega con ERA5-Land).'; return; }
  const deps = [...new Set(r.map((x) => x.departamento))];
  const z = deps.map((d) => [1, 2, 3, 4, 5, 6, 7, 8].map((k) => r.find((x) => x.departamento === d && x.rezago_semanas === k)?.rho ?? null));
  const txt = deps.map((d) => [1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const x = r.find((y) => y.departamento === d && y.rezago_semanas === k); return x ? `${x.rho.toFixed(2)}${x.mejor_rezago ? ' ★' : ''}` : ''; }));
  Plotly.react('g-rezdep', [{ type: 'heatmap', x: [1, 2, 3, 4, 5, 6, 7, 8], y: deps, z, text: txt, texttemplate: '%{text}', zmin: -0.6, zmax: 0.6, colorscale: 'RdBu', reversescale: true, colorbar: { title: 'ρ' } }],
    { ...LAYOUT, hovermode: 'closest', xaxis: { title: 'rezago (semanas antes de los casos)', dtick: 1 }, yaxis: { automargin: true } }, PLOT);
  const x = r[0];
  $('#i-rez-nota').textContent = `Correlación de Spearman entre los casos semanales del departamento (log) y la variable ${x.serie === 'anomalia' ? 'como anomalía respecto de su media de cada semana del año (quita el ciclo estacional común)' : 'original'}, ${x.desde} a ${x.hasta}, solo semanas observadas. ★ = rezago de mayor |ρ|. Exploratorio: asociación, no causalidad; las series están autocorrelacionadas, así que los valores p no son confiables.`;
}

async function rezagos() {
  const f = F();
  const r = await api('/investigacion/rezagos?' + qs({ variable: $('#i-var').value, departamento: f.departamento, ubigeo: f.ubigeo }));
  Plotly.react('g-rez', [{ x: r.resultados.map((x) => x.rezago_semanas), y: r.resultados.map((x) => x.spearman), type: 'bar', marker: { color: '#0b4f6c' } }],
    { ...LAYOUT, xaxis: { title: 'rezago (semanas)' }, yaxis: { title: 'Spearman', range: [-1, 1] } }, PLOT);
}

const DEP = { 13: 'La Libertad', 14: 'Lambayeque', 20: 'Piura', 24: 'Tumbes' };
const DSG_MODELOS = ['ens_gbm_M4_persistencia', 'gbm_M4', 'gbm_M5', 'persistencia', 'estacional'];

// V01.2, punto 10: desempeño por departamento, distrito, temporada, condición y horizonte
function desagregado() {
  const tipo = $('#i-dsg').value;
  const t = S.metricas?.[`metricas_${tipo}`];
  if (!t) { $('#t-dsg').innerHTML = '<p class="nota">Aparece después de la próxima evaluación de «Datos y modelo».</p>'; $('#i-dsg-nota').textContent = ''; return; }
  const h = F().h;
  const porH = !['por_distrito', 'por_departamento_temporada'].includes(tipo);
  const nombres = Object.fromEntries((S.territorios || []).map((x) => [x.ubigeo, x.distrito]));
  const etiqueta = (x) => tipo === 'por_distrito' ? `${nombres[x.ubigeo] || x.ubigeo} (${DEP[+String(x.ubigeo).slice(0, 2)] || ''})`
    : tipo === 'por_temporada' ? x.temporada : tipo === 'por_condicion' ? (x.condicion === 'sobre_umbral' ? 'Sobre el umbral (brote)' : 'Bajo el umbral')
      : tipo === 'por_departamento_temporada' ? `${DEP[x.departamento] || x.departamento} · ${x.temporada}` : (DEP[x.departamento] || x.departamento);
  const f = t.filter((x) => (!porH || x.h === h) && DSG_MODELOS.includes(x.modelo));
  const grupos = [...new Set(f.map(etiqueta))].sort();
  const vig = 'ens_gbm_M4_persistencia';
  const filas = grupos.map((g) => {
    const v = f.find((x) => x.modelo === vig && etiqueta(x) === g) || {};
    const m5 = f.find((x) => x.modelo === 'gbm_M5' && etiqueta(x) === g) || {};
    const r = v.wis_relativo_persistencia;
    return [esc(g), fmt(v.n), fmt(v.mae, 2), fmt(v.wis, 2), r === undefined ? 'sin datos' : (r < 1 ? `<b>${fmt(r, 2)}</b>` : fmt(r, 2)),
      pct(v.cobertura_90), fmt(v.auroc, 3), pct(v.sensibilidad_50), fmt(v.semanas_brote), fmt(m5.wis_relativo_persistencia, 2)];
  });
  $('#t-dsg').innerHTML = tabla(['Grupo', 'n', 'MAE', 'WIS', 'WIS / persistencia', 'Cob. 90 %', 'AUROC', 'Sensibilidad (P ≥ 0,5)', 'Semanas en brote', 'M5: WIS / persistencia'], filas);
  $('#i-dsg-nota').textContent = `Modelo vigente (${nombreModelo(vig)}) ${porH ? `a ${h * 7} días` : 'a 14 días'}. WIS / persistencia < 1 (en negrita) = mejor que repetir la última semana conocida, en el mismo grupo. ` +
    'Temporada epidémica: de la SE 27 a la SE 26 del año siguiente. M5 (índice aédico estimado) es experimental.';
  $('#i-desc-dsg').innerHTML = '<a class="boton" href="#">CSV</a>';
  $('#i-desc-dsg a').onclick = (ev) => { ev.preventDefault(); csvLocal(`metricas_${tipo}.csv`, t); };
}

function csvLocal(nombre, filas) {
  if (!filas.length) return;
  const cols = Object.keys(filas[0]);
  const txt = [cols.join(','), ...filas.map((r) => cols.map((c) => { const v = r[c] ?? ''; return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv' }));
  a.download = nombre;
  a.click();
}

// V01.2: M5 posterior al entrenamiento entomológico, observados vs estimados 2026, ondas, nowcast y prospectiva
function estudiosV012() {
  const m = S.metricas || {};
  const ev = m.evaluacion || {};
  const filas = [];
  const m5 = ev.m5_indice_aedico_estimado;
  if (m5) {
    const pr = (m5.prueba_pareada_posterior || []).map((c) => `${nombreModelo(c.comparado)} vs ${nombreModelo(c.base)}, ${c.h * 7} d: ${fmt(c.razon, 3)} (IC 95 % ${fmt(c.ic95[0], 3)}–${fmt(c.ic95[1], 3)})`).join('<br>');
    filas.push(['Índice aédico (M5) solo después del entrenamiento entomológico', `Desde ${m5.periodo_posterior_desde || '2021-03-21'}. Razón de WIS (< 1 = M5 mejor):<br>${pr || 'sin datos'}`, esc(m5.conclusion || '')]);
  }
  const c26 = m.comparacion_entrenamiento_2026;
  if (c26) {
    const r = (v) => c26.filter((x) => x.version === v).map((x) => `${x.h * 7} d: ${fmt(x.mae_total)}`).join(', ');
    filas.push(['Entrenar solo con observados vs con estimados 2026', `Error absoluto medio del total departamental semanal 2026 — solo observados: ${r('solo_observados')}; con estimados: ${r('con_estimados_2026')}`,
      esc(m.comparacion_entrenamiento_2026_resumen?.conclusion || '')]);
  }
  const o = m.ondas_evaluacion;
  if (o?.global?.modelo_inicio) {
    const g = o.global;
    const mt = (o.misma_tasa_falsas_alarmas || []).map((x) => `${pct(x.falsas_alarmas)} falsas alarmas: ${pct(x.sensibilidad_modelo_inicio)} vs ${pct(x.sensibilidad_referencia_vigente)}`).join('; ');
    const al = (m.ondas_vigente || []).filter((x) => x.alerta_inicio === true || x.alerta_inicio === 'True');
    filas.push(['Inicio de ondas epidémicas (próximas 4 semanas)', `AUROC ${fmt(g.modelo_inicio.auc, 3)} (vigente ${fmt(g.referencia_vigente?.auc, 3)}); ${fmt(g.modelo_inicio.positivos)} inicios. Sensibilidad a igual tasa de falsas alarmas (modelo de ondas vs vigente): ${mt}. ` +
      `Ahora: ${al.length} distrito(s) con alerta de inicio.`, esc(o.conclusion || '')]);
  }
  const n = m.nowcast;
  if (n) filas.push(['Nowcasting bayesiano de retrasos de notificación', esc(n.motivo || ''), n.estado === 'activo' ? 'Activo (experimental).' : 'Inactivo: se activa solo cuando hay suficientes cortes sucesivos.']);
  const p = m.prospectiva_evaluacion;
  if (p) filas.push(['Validación prospectiva 2027 (preregistro)', `${fmt(p.registros?.lotes ?? p.cadena?.lotes)} pronóstico(s) semanales registrados; cadena SHA-256 ${p.cadena?.integra ? 'íntegra ✓' : '<b>ALTERADA</b>'}. ${esc(p.estado || '')}.`,
    'Protocolo: docs/PROTOCOLO_VALIDACION_PROSPECTIVA_2027.md. Las predicciones siguen siendo experimentales hasta demostrar utilidad sanitaria.']);
  $('#t-v012').innerHTML = filas.length ? tabla(['Estudio', 'Resultado', 'Conclusión'], filas) : '<p class="nota">Aparecen después de la próxima corrida de «Datos y modelo».</p>';
}

export function enlazarInvestigacion() {
  $('#i-dsg').onchange = desagregado;
  $('#i-var').onchange = rezagos;
  $('#i-rvar').onchange = rezagosDep;
  $('#i-rserie').onchange = rezagosDep;
  $('#i-moran').onclick = async () => {
    const f = F();
    const r = await api('/investigacion/moran?' + qs({ desde: f.desde || '2023-01-01', hasta: f.hasta || new Date().toISOString().slice(0, 10) }));
    $('#i-moran-res').innerHTML = `<p>I = <b>${fmt(r.I, 3)}</b> (esperado ${fmt(r.esperado, 3)}), p = ${fmt(r.p_permutacion, 3)} con ${r.n_distritos} distritos. Pesos: ${r.pesos}.</p>`;
  };
}
