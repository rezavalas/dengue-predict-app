import { $, LAYOUT, PLOT, S, api, esc, puede, qs } from '../nucleo.js';
import { F, seleccion } from '../filtros.js';

const OTRAS = { hr: 'Humedad relativa', rocio: 'Temperatura de rocío', presion: 'Presión superficial', viento: 'Viento a 10 m',
  radiacion: 'Radiación solar', suelo: 'Humedad del suelo' };

function distritoClima() {      // sin distrito elegido: el más poblado de la selección
  const sel = seleccion();
  return F().ubigeo || [...S.territorios].filter((t) => sel.includes(t.ubigeo)).sort((a, b) => (b.habitantes || 0) - (a.habitantes || 0))[0]?.ubigeo;
}

export async function vClima() {
  const u = distritoClima();
  const t = S.territorios.find((x) => x.ubigeo === u);
  $('#c-dist').textContent = t ? `${t.distrito} (${t.provincia})` : '';
  const f = F();
  const desde = f.desde || '2020-01-01';
  const c = await api('/clima?' + qs({ ubigeo: u, desde, hasta: f.hasta, fuente: $('#c-fuente').value }));
  const nombres = { era5_land: 'ERA5-Land', nasa_power: 'NASA POWER' };
  const actual = $('#c-fuente').value;
  $('#c-fuente').innerHTML = c.fuentes_disponibles.map((x) => `<option value="${x}">${nombres[x] || x}${x === c.fuente_principal ? ' (usada por el modelo)' : ''}</option>`).join('');
  $('#c-fuente').value = actual && c.fuentes_disponibles.includes(actual) ? actual : c.fuente;
  const s = c.serie, x = s.map((r) => r.inicio_semana);
  Plotly.react('g-clima', [
    { x, y: s.map((r) => r.tmax), name: 'T máx (°C)', line: { color: '#d62828' } },
    { x, y: s.map((r) => r.tmed), name: 'T media (°C)', line: { color: '#f08a24' } },
    { x, y: s.map((r) => r.tmin), name: 'T mín (°C)', line: { color: '#2b7bba' } },
    { x, y: s.map((r) => r.pp), name: 'Lluvia semanal (mm)', type: 'bar', yaxis: 'y2', marker: { color: 'rgba(1,186,239,.5)' } },
  ], { ...LAYOUT, yaxis: { title: '°C' }, yaxis2: { overlaying: 'y', side: 'right', title: 'mm', showgrid: false } }, PLOT);
  const disp = Object.keys(OTRAS).filter((v) => s.some((r) => r[v] !== null && r[v] !== undefined));
  const sel = $('#c-var').value;
  $('#c-var').innerHTML = disp.map((v) => `<option value="${v}">${OTRAS[v]}</option>`).join('');
  $('#c-var').value = disp.includes(sel) ? sel : disp[0] || '';
  otraVariable(s, c.unidades);
  $('#c-var').onchange = () => otraVariable(s, c.unidades);
  $('#c-nota').textContent = `${c.nota || ''} Última semana disponible: ${c.ultima_semana || 'sin datos'}. Una sola fuente por gráfico (no se mezclan). Semanas con menos de 4 días de datos: sin dato.`;
  const e = await api('/enso?desde=' + desde);
  const by = (i) => e.filter((r) => r.indice === i);
  Plotly.react('g-enso', [['nino12_anom', 'Anomalía Niño 1+2 (semanal)', '#d62828'], ['nino34_anom', 'Anomalía Niño 3.4 (semanal)', '#0b4f6c'], ['icen', 'ICEN (mensual)', '#f08a24'], ['oni', 'ONI (mensual)', '#2e9e44']]
    .map(([i, n, col]) => ({ x: by(i).map((r) => r.periodo), y: by(i).map((r) => r.valor), name: n, line: { color: col, shape: i.length < 5 ? 'hv' : 'linear' } })),
  { ...LAYOUT, yaxis: { title: '°C' }, shapes: [0.4, 1.0, 1.7].map((y) => ({ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: y, y1: y, line: { dash: 'dot', color: '#bbb', width: 1 } })) }, PLOT);
  const pub = ['nino12_anom', 'icen', 'oni'].map((i) => { const d = by(i); return d.length ? `${i.replace('_anom', '')}: ${d[d.length - 1].periodo} (publicado ${d[d.length - 1].fecha_publicacion})` : null; }).filter(Boolean);
  $('#c-enso-nota').textContent = 'Valores en la fecha en que se publicaron (sin información futura). Último dato: ' + pub.join(' · ');
  if (puede('ver_estaciones')) {
    $('#c-estaciones').hidden = false;
    if (!$('#c-est').options.length) {
      const l = await api('/estaciones');
      $('#c-est').innerHTML = l.map((r) => `<option>${esc(r.estacion)}</option>`).join('');
      $('#c-est').onchange = estacion;
    }
    estacion();
  }
}

function otraVariable(s, unidades) {
  const v = $('#c-var').value;
  if (!v) { Plotly.purge('g-clima2'); return; }
  Plotly.react('g-clima2', [{ x: s.map((r) => r.inicio_semana), y: s.map((r) => r[v]), name: OTRAS[v], line: { color: '#0b4f6c' } }],
    { ...LAYOUT, yaxis: { title: unidades[v] || '' } }, PLOT);
}

async function estacion() {
  const e = await api('/estaciones?estacion=' + encodeURIComponent($('#c-est').value));
  const s = e.serie, x = s.map((r) => r.inicio_semana);
  Plotly.react('g-est', [{ x, y: s.map((r) => r.tmax), name: 'T máx' }, { x, y: s.map((r) => r.tmin), name: 'T mín' },
    { x, y: s.map((r) => r.pp), name: 'Lluvia (mm)', type: 'bar', yaxis: 'y2', marker: { color: 'rgba(1,186,239,.5)' } },
    { x, y: s.map((r) => r.cobertura * 100), name: 'Cobertura (%)', yaxis: 'y3', visible: 'legendonly' }],
  { ...LAYOUT, yaxis: { title: '°C' }, yaxis2: { overlaying: 'y', side: 'right', showgrid: false }, yaxis3: { overlaying: 'y', range: [0, 100], showticklabels: false } }, PLOT);
}

export function enlazarClima(refrescar) { $('#c-fuente').onchange = refrescar; }
