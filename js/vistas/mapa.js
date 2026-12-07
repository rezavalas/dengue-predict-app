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
    $('#m-fuente').textContent = `CDC-MINSA (Datos Abiertos), ${f.etiqueta}. ` + (conEst ? `El período incluye casos ${est.desde}–${est.hasta} ESTIMADOS por distrito (reparto de la serie departamental oficial). ` : '') + (anio ? `Población INEI ${anio}.` : 'Sin población oficial para el período.') +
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
