import { $, COLOR, NIVEL_TXT, S, UMBRAL_TXT, api, esc, fmt, nombreModelo, pct, qs, diasH } from '../nucleo.js';
import { F, pronSel, seleccion } from '../filtros.js';

export async function vMapa() {
  if (!S.geo) S.geo = await api('/mapas/distritos.geojson');
  const capa = $('#m-capa').value, f = F();
  const valores = {};
  let colorExpr, leyenda;
  if (capa === 'riesgo') {
    pronSel(f.h).forEach((p) => { valores[p.ubigeo] = p; });
    S.geo.features.forEach((ft) => { const p = valores[ft.properties.ubigeo]; ft.properties.nivel = p ? p.nivel : 'gris';
      ft.properties.info = p ? `${p.semana_objetivo}: mediana ${fmt(p.p50)} (IC90 ${fmt(p.p05)}–${fmt(p.p95)}); P(>${fmt(p.umbral)}) = ${pct(p.prob_brote)}` : 'sin datos'; });
    colorExpr = ['match', ['get', 'nivel'], ...Object.entries(COLOR).flat(), COLOR.gris];
    const u = S.metricas?.evaluacion?.umbral;
    leyenda = Object.entries(NIVEL_TXT).map(([k, t]) => `<span><i style="background:${COLOR[k]}"></i>${t}</span>`).join('') +
      `<span>Umbral: ${u ? `${UMBRAL_TXT[u.metodo] || u.metodo} de ${u.anios_completos} años completos, mínimo ${u.minimo_casos} casos` : 'P75 de 5 años completos'}</span>`;
    const ej = S.pron?.ejecucion;
    $('#m-fuente').textContent = ej ? `Pronóstico ${(ej.estado_validacion || 'experimental').toUpperCase()} · ${nombreModelo(ej.model_id)} · corte de datos ${ej.corte_datos} · h = ${f.h}: ${diasH(f.h)} días desde la emisión (${ej.fecha_emision})${ej.casos_hasta_corte && ej.casos_hasta_corte.startsWith('estimados') ? '; casos de partida estimados por distrito' : ''}.` : 'Sin pronóstico vigente.';
  } else if (capa === 'vulnerabilidad_climatica') {
    const A = await api('/ambiente');
    (A.vulnerabilidad || []).forEach((r) => { valores[r.ubigeo] = r; });
    const pal = ['#fff5eb', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'];
    S.geo.features.forEach((ft) => { const r = valores[ft.properties.ubigeo]; ft.properties.v = r && r.indice != null ? r.indice : -1;
      ft.properties.info = r ? `Índice ${fmt(r.indice, 1)} · idoneidad térmica ${fmt(r.idoneidad_termica, 2)} · ${fmt(r.pct_semanas_temp_favorable, 1)} % semanas con temperatura favorable · ${fmt(r.pct_semanas_lluvia_10mm, 1)} % semanas con lluvia ≥ 10 mm` : 'sin dato'; });
    colorExpr = ['case', ['<', ['get', 'v'], 0], COLOR.gris, ['step', ['get', 'v'], pal[0], 20, pal[1], 40, pal[2], 60, pal[3], 80, pal[4]]];
    leyenda = ['0-20', '20-40', '40-60', '60-80', '80-100'].map((t, i) => `<span><i style="background:${pal[i]}"></i>${t}</span>`).join('') + `<span><i style="background:${COLOR.gris}"></i>Sin dato</span>`;
    $('#m-fuente').textContent = 'EXPERIMENTAL (V01.4). Índice 0-100 = promedio de rangos percentiles de: idoneidad térmica para Ae. aegypti (Mordecai et al. 2017), % de semanas con temperatura favorable, % de semanas con lluvia ≥ 10 mm' +
      ((A.vulnerabilidad || []).some((r) => r.sensibilidad_dlnm_temperatura != null) ? ', sensibilidad DLNM a la temperatura' : '') + ((A.vulnerabilidad || []).some((r) => r.isla_calor_modis != null) ? ' e isla de calor MODIS' : '') + '; últimos 5 años de ERA5-Land. Ordena distritos por condiciones climáticas favorables; no es una probabilidad ni prueba causalidad.';
  } else if (capa in AMB || capa === 'vulnerabilidad') {
    [colorExpr, leyenda] = await capaAmbiental(capa, f, valores);
  } else if (capa === 'calidad') {
    const c = await api('/calidad/distritos');
    c.forEach((r) => { valores[r.ubigeo] = r; });
    S.geo.features.forEach((ft) => { const r = valores[ft.properties.ubigeo]; ft.properties.nivel = r && r.informacion_insuficiente ? 'naranja' : 'verde';
      ft.properties.info = r && r.motivos ? 'Información insuficiente: ' + r.motivos : 'Información suficiente'; });
    colorExpr = ['match', ['get', 'nivel'], 'naranja', COLOR.naranja, COLOR.verde];
    leyenda = `<span><i style="background:${COLOR.verde}"></i>Suficiente</span><span><i style="background:${COLOR.naranja}"></i>Insuficiente (interpretar con cautela)</span>`;
    const sinMapa = c.filter((r) => !r.tiene_mapa).map((r) => r.distrito);
    $('#m-fuente').textContent = sinMapa.length ? `Sin polígono en el mapa (aparecen en tablas y reportes): ${sinMapa.join(', ')}.` : '';
  } else {
    const d = await api('/casos/distritos?' + qs({ desde: f.desde, hasta: f.hasta, clasificacion: f.clasificacion }));
    d.forEach((r) => { valores[r.ubigeo] = r; });
    const campo = capa === 'incidencia' ? 'incidencia_100k' : 'casos';
    const vals = d.map((r) => r[campo]).filter((v) => v !== null && v > 0).sort((a, b) => a - b);
    const q = [0.2, 0.4, 0.6, 0.8].map((p) => vals[Math.floor(p * (vals.length - 1))] || 0);
    const pal = ['#fff5eb', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'];
    S.geo.features.forEach((ft) => { const r = valores[ft.properties.ubigeo]; ft.properties.v = r && r[campo] !== null ? r[campo] : -1;
      ft.properties.info = r ? `Casos ${fmt(r.casos)} · ${r.sin_denominador ? 'sin población oficial' : fmt(r.incidencia_100k, 1) + ' /100 mil'}` : 'sin datos'; });
    colorExpr = ['case', ['<', ['get', 'v'], 0], COLOR.gris, ['==', ['get', 'v'], 0], '#f7fbff',
      ['step', ['get', 'v'], pal[0], q[0] || 1e-9, pal[1], q[1] || 2e-9, pal[2], q[2] || 3e-9, pal[3], q[3] || 4e-9, pal[4]]];
    leyenda = `<span><i style="background:${COLOR.gris}"></i>Sin datos</span><span><i style="background:#f7fbff;border:1px solid #ccc"></i>0</span>` +
      pal.map((c, i) => `<span><i style="background:${c}"></i>${i ? '≥ ' + fmt(q[i - 1], 1) : '> 0'}</span>`).join('');
    const anio = d.find((r) => r.anio_poblacion)?.anio_poblacion;
    const est = S.estado.casos_estimados;
    const conEst = est && (!f.hasta || f.hasta >= est.inicio) && (!f.desde || f.desde <= est.fin);
    $('#m-fuente').textContent = `CDC-MINSA (Datos Abiertos), ${f.etiqueta}. ` + (conEst ? `El período incluye casos ${est.desde}–${est.hasta} ESTIMADOS por distrito (mapa CDC: reparto de la serie departamental oficial). ` : '') + (anio ? `Población INEI ${anio}.` : 'Sin población oficial para el período.') +
      (S.estado.simulado ? ' DATOS SIMULADOS.' : '');
  }
  $('#m-leyenda').innerHTML = leyenda;
  const pintar = () => {
    const m = S.mapa;
    if (m.getSource('d')) { m.getSource('d').setData(S.geo); } else {
      m.addSource('d', { type: 'geojson', data: S.geo });
      m.addLayer({ id: 'relleno', type: 'fill', source: 'd', paint: { 'fill-color': colorExpr, 'fill-opacity': 0.75 } });
      m.addLayer({ id: 'borde', type: 'line', source: 'd', paint: { 'line-color': '#555', 'line-width': 0.4 } });
      m.on('click', 'relleno', (e) => { const p = e.features[0].properties;
        new maplibregl.Popup().setLngLat(e.lngLat).setHTML(`<b>${esc(p.nombre)}</b><br>${esc(p.provincia)}, ${esc(p.departamento)}<br>${esc(p.info)}<br><small>UBIGEO ${p.ubigeo}</small>`).addTo(m); });
      m.on('mouseenter', 'relleno', () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'relleno', () => { m.getCanvas().style.cursor = ''; });
    }
    m.setPaintProperty('relleno', 'fill-color', colorExpr);
    const sel = new Set(seleccion());
    m.setPaintProperty('borde', 'line-width', ['case', ['in', ['get', 'ubigeo'], ['literal', [...sel]]], sel.size < S.territorios.length ? 2 : 0.4, 0.4]);
    red();
  };
  if (!S.mapa) {
    S.mapa = new maplibregl.Map({ container: 'mapa', center: [-80.2, -5.8], zoom: 6,
      // En la versión para Claude no se pueden cargar teselas externas: fondo liso con los límites distritales.
      style: S.local ? { version: 8, sources: {}, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#e8eef2' } }] }
        : { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap' } },
          layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-opacity': 0.6 } }] } });
    S.mapa.addControl(new maplibregl.NavigationControl());
    S.mapa.addControl(new maplibregl.ScaleControl({ unit: 'metric' }));
    S.mapa.on('load', pintar);
  } else if (S.mapa.loaded()) { pintar(); S.mapa.resize(); }
}

/* Capas ambientales (V01.1, punto 9): promedio de los meses del período (la precipitación se suma). */
const AMB = {
  lst_media: { t: 'LST media', u: '°C', pal: 'calor', fmt: 1 },
  lst_anom: { t: 'Anomalía LST', u: '°C', pal: 'div', fmt: 1 },
  calor_relativo: { t: 'Isla de calor (p90 del distrito − mediana de la escena)', u: '°C', pal: 'calor', fmt: 1 },
  pp: { t: 'Precipitación', u: 'mm', pal: 'agua', fmt: 0, suma: true },
  pp_pct_normal: { t: 'Precipitación', u: '% de la normal', pal: 'divpp', fmt: 0 },
  pp_normal: { t: 'Precipitación normal', u: 'mm', pal: 'agua', fmt: 0, suma: true },
  tmed_anom: { t: 'Anomalía de temperatura del aire', u: '°C', pal: 'div', fmt: 1 },
  tsup: { t: 'Temperatura de superficie ERA5-Land', u: '°C', pal: 'calor', fmt: 1 },
  imerg_pp: { t: 'Precipitación satelital GPM IMERG', u: 'mm', pal: 'agua', fmt: 0, suma: true },
  imerg_pct: { t: 'Precipitación IMERG', u: '% de la normal', pal: 'divpp', fmt: 0 },
  eco_lst_media: { t: 'LST ECOSTRESS (pasadas diurnas)', u: '°C', pal: 'calor', fmt: 1 },
  eco_calor_relativo: { t: 'Isla de calor ECOSTRESS', u: '°C', pal: 'calor', fmt: 1 },
};
const PALETAS = { calor: ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'], agua: ['#f0f9e8', '#bae4bc', '#7bccc4', '#43a2ca', '#0868ac'],
  div: ['#2166ac', '#92c5de', '#f7f7f7', '#f4a582', '#b2182b'], divpp: ['#a6611a', '#dfc27d', '#f5f5f5', '#80cdc1', '#018571'] };
const CLASE_VUL = { 'muy baja': '#ffffd4', baja: '#fed98e', media: '#fe9929', alta: '#d95f0e', 'muy alta': '#993404' };

async function capaAmbiental(capa, f, valores) {
  if (!S.capas) S.capas = await api('/mapas/capas');
  const C = S.capas;
  if (capa === 'vulnerabilidad') {
    C.vulnerabilidad.forEach((r) => { valores[r.ubigeo] = r; });
    S.geo.features.forEach((ft) => { const r = valores[ft.properties.ubigeo]; ft.properties.nivel = r ? r.clase : 'sin dato';
      ft.properties.info = r ? `Índice ${fmt(r.indice, 2)} (${r.clase}) · incidencia media ${fmt(r.incidencia_media_100k, 0)}/100 mil · ${fmt(r.pct_semanas_sobre_umbral, 1)} % de semanas sobre el umbral` +
        (r.calor_relativo_lst != null ? ` · isla de calor ${fmt(r.calor_relativo_lst, 1)} °C` : '') + ` (${r.periodo})` : 'sin dato'; });
    const per = C.vulnerabilidad[0]?.periodo || '';
    $('#m-fuente').textContent = `EXPERIMENTAL. Índice relativo 0-1 (promedio de rangos percentiles entre los distritos de las cuatro regiones) con casos OBSERVADOS ${per}: incidencia media anual (INEI), % de semanas sobre el umbral epidémico` +
      (C.vulnerabilidad.some((r) => r.calor_relativo_lst != null) ? ' e isla de calor de la superficie (Landsat)' : '') + '. Ordena distritos; no es una probabilidad. No depende del período elegido.';
    return [['match', ['get', 'nivel'], ...Object.entries(CLASE_VUL).flat(), COLOR.gris],
      Object.entries(CLASE_VUL).map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join('') + `<span><i style="background:${COLOR.gris}"></i>Sin dato</span>`];
  }
  const a = AMB[capa], datos = C.variables[capa === 'imerg_pct' ? 'imerg_pp' : capa];
  const d0 = (f.desde || '0000').slice(0, 7), d1 = (f.hasta || '9999').slice(0, 7);
  let idx = C.meses.map((m, i) => (m >= d0 && m <= d1 ? i : -1)).filter((i) => i >= 0);
  let aviso = '';
  const conDato = (ii) => datos && ii.some((i) => datos.some((fila) => fila[i] != null));
  if (datos && !conDato(idx)) {   // sin dato en el período: último mes con dato
    const ult = [...C.meses.keys()].reverse().find((i) => datos.some((fila) => fila[i] != null));
    if (ult !== undefined) { idx = [ult]; aviso = `Sin dato en el período elegido; se muestra el último mes con dato (${C.meses[ult]}). `; }
  }
  const vals = [];
  C.ubigeos.forEach((u, k) => {
    const [vp, vn] = capa === 'imerg_pct' ? ['imerg_pp', 'imerg_pp_normal'] : ['pp', 'pp_normal'];
    if ((capa === 'pp_pct_normal' || capa === 'imerg_pct') && C.variables[vp] && C.variables[vn]) {   // Σ lluvia / Σ normal
      const ii = idx.filter((i) => C.variables[vp][k][i] != null && C.variables[vn][k][i] != null);
      const n = ii.reduce((s, i) => s + C.variables[vn][k][i], 0);
      if (!ii.length || n < 1) return;
      const v = 100 * ii.reduce((s, i) => s + C.variables[vp][k][i], 0) / n;
      valores[u] = { v, n: ii.length }; vals.push(v); return;
    }
    const xs = datos ? idx.map((i) => datos[k][i]).filter((x) => x != null) : [];
    if (!xs.length) return;
    const v = a.suma ? xs.reduce((s, x) => s + x, 0) * idx.length / xs.length : xs.reduce((s, x) => s + x, 0) / xs.length;
    valores[u] = { v, n: xs.length }; vals.push(v);
  });
  vals.sort((x, y) => x - y);
  let cortes;
  if (a.pal === 'div') { const m = Math.max(0.5, Math.abs(vals[Math.floor(0.05 * (vals.length - 1))] || 0), Math.abs(vals[Math.floor(0.95 * (vals.length - 1))] || 0)); cortes = [-0.6 * m, -0.2 * m, 0.2 * m, 0.6 * m]; }
  else if (a.pal === 'divpp') cortes = [50, 85, 115, 200];
  else cortes = [0.2, 0.4, 0.6, 0.8].map((p) => vals[Math.floor(p * (vals.length - 1))] ?? 0);
  for (let i = 1; i < 4; i++) if (cortes[i] <= cortes[i - 1]) cortes[i] = cortes[i - 1] + 1e-6;
  const pal = PALETAS[a.pal];
  S.geo.features.forEach((ft) => { const r = valores[ft.properties.ubigeo]; ft.properties.v = r ? r.v : null;
    ft.properties.info = r ? `${a.t}: ${fmt(r.v, a.fmt)} ${a.u} (${r.n} de ${idx.length} meses con dato)` : 'sin dato (nubes o fuera de cobertura; no es cero)'; });
  const colorExpr = ['case', ['==', ['get', 'v'], null], COLOR.gris, ['step', ['get', 'v'], pal[0], cortes[0], pal[1], cortes[1], pal[2], cortes[2], pal[3], cortes[3], pal[4]]];
  const leyenda = `<span><i style="background:${COLOR.gris}"></i>Sin dato</span>` +
    pal.map((c, i) => `<span><i style="background:${c}"></i>${i ? '≥ ' + fmt(cortes[i - 1], a.fmt) : '<' + ' ' + fmt(cortes[0], a.fmt)} ${a.u}</span>`).join('');
  const eco = capa.startsWith('eco_');
  const lst = eco || capa.startsWith('lst') || capa === 'calor_relativo';
  const fuente = capa.startsWith('imerg') ? (C.fuentes?.imerg || 'GPM IMERG (aún sin datos procesados)') : eco ? (C.fuentes?.ecostress || 'ECOSTRESS (aún sin datos procesados)') : lst ? (C.fuentes?.lst || 'Landsat 8/9 (aún sin datos procesados)') : (capa === 'tsup' || C.fuentes?.clima === 'era5_land' ? 'ERA5-Land (Copernicus)' : 'NASA POWER');
  $('#m-fuente').textContent = `${aviso}EXPERIMENTAL. ${a.t} (${a.u}), ${f.etiqueta}${a.suma ? ', total' : ', promedio mensual'}. Fuente: ${fuente}. ` +
    (lst ? 'Temperatura de la SUPERFICIE con cielo despejado (techos, suelo), no del aire; meses nublados sin dato. ' : '') +
    (capa.endsWith('anom') ? 'Referencia: mismo mes de todos los años disponibles. ' : '') + (capa === 'pp_pct_normal' || capa === 'imerg_pct' ? 'Lluvia total del período ÷ lluvia normal de esos meses (media 2001-2025); en la costa árida, porcentajes de meses secos son volátiles. ' : '') +
    (!datos ? 'Esta capa aún no tiene datos.' : '');
  return [colorExpr, leyenda];
}

export async function red() {
  const m = S.mapa; if (!m || !m.loaded()) return;
  if ($('#m-red').checked && !m.getSource('red')) {
    const c = await api('/mapas/conectividad');
    const pos = Object.fromEntries(S.territorios.map((t) => [t.ubigeo, [t.lon, t.lat]]));
    const fs = c.aristas.filter((a) => pos[a.origen] && pos[a.destino]).map((a) => ({ type: 'Feature', properties: { peso: a.peso },
      geometry: { type: 'LineString', coordinates: [pos[a.origen], pos[a.destino]] } }));
    m.addSource('red', { type: 'geojson', data: { type: 'FeatureCollection', features: fs } });
    m.addLayer({ id: 'red', type: 'line', source: 'red', paint: { 'line-color': '#01baef', 'line-width': 1, 'line-opacity': 0.6 } });
  }
  if (m.getLayer('red')) m.setLayoutProperty('red', 'visibility', $('#m-red').checked ? 'visible' : 'none');
}

export function enlazarMapa() {
  $('#m-capa').onchange = () => vMapa();
  $('#m-red').onchange = () => red();
}
