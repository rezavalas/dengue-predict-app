/* Núcleo compartido: estado, utilidades de formato, llamadas a la API y descargas. */
export const API = '/api/v1';
let tok = null; try { tok = localStorage.getItem('dpi_token'); } catch (e) { /* sin almacenamiento */ }
export const S = { token: tok, local: null, descargaLocal: null, yo: null, territorios: [], geo: null, mapa: null,
  pron: null, vista: 'resumen', estado: null, metricas: null, alSalir: () => {} };
export const COLOR = { verde: '#2e9e44', amarillo: '#f2c230', naranja: '#f08a24', rojo: '#d62828', gris: '#9aa5ad' };
export const NIVEL_TXT = { verde: 'Bajo', amarillo: 'Moderado', naranja: 'Alto', rojo: 'Muy alto', gris: 'Indeterminado' };
export const MODELOS = {
  persistencia: 'Referencia: persistencia (última semana)', estacional: 'Referencia estacional (misma semana, años previos)',
  M1: 'M1 · epidemiológicas', M2: 'M2 · + meteorológicas', M3: 'M3 · + oceanográficas (ENSO)', M4: 'M4 · + espaciales (vecinos)',
  M5: 'M5 · + índice aédico estimado (EXPERIMENTAL)', M4D: 'M4D · M4 + dinámica epidemiológica (EXPERIMENTAL, V01.3)',
};
export const UMBRAL_TXT = { p75: 'P75', p90: 'P90', p95: 'P95', canal_endemico: 'Canal endémico', media_2de: 'Media + 2 DE' };
export const $ = (s) => document.querySelector(s);
export const fmt = (v, d = 0) => (v === null || v === undefined || Number.isNaN(v)) ? 'sin datos'
  : Number(v).toLocaleString('es-PE', { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (v) => (v === null || v === undefined || Number.isNaN(v)) ? 'sin datos' : Math.round(v * 100) + ' %';
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const PLOT = { displaylogo: false, responsive: true, locale: 'es' };
export const LAYOUT = { margin: { l: 50, r: 20, t: 10, b: 40 }, legend: { orientation: 'h', y: -0.2 }, font: { size: 12 },
  paper_bgcolor: '#fff', plot_bgcolor: '#fff', hovermode: 'x unified' };

/** Nombre legible de un modelo: 'gbm_M3' -> 'GBM · M3 · + oceanográficas (ENSO)'. */
export function nombreModelo(m) {
  if (!m) return '—';
  if (MODELOS[m]) return MODELOS[m];
  if (m.startsWith('ens_')) return `Combinado: ${nombreModelo(m.slice(4, m.lastIndexOf('_')))} + persistencia`;
  const [tipo, conj] = m.includes('_M') ? [m.slice(0, m.lastIndexOf('_')), m.slice(m.lastIndexOf('_') + 1)] : [m, 'M4'];
  return `${tipo === 'gbm' ? 'GBM' : tipo === 'glm_nb' ? 'Binomial negativa' : tipo} · ${MODELOS[conj] || conj}`;
}

export async function api(ruta, opts = {}) {
  if (S.local) return S.local(ruta, opts);          // versión sin servidor (artifact de Claude)
  const h = opts.headers || {};
  if (S.token) h.Authorization = 'Bearer ' + S.token;
  if (opts.json) { h['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
  const r = await fetch(API + ruta, { ...opts, headers: h });
  if (r.status === 401) { S.alSalir(); throw new Error('Sesión vencida'); }
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).detail; } catch (e) { /* sin cuerpo */ } throw new Error(m); }
  return r.json();
}

/** Manejador de clic que descarga un reporte con el token (fetch + blob). */
export function descargar(ruta) {
  return async (ev) => {
    ev.preventDefault();
    const r = await fetch(API + ruta(), { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) { alerta('No se pudo descargar: ' + r.status); return; }
    const b = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = (r.headers.get('Content-Disposition') || '').split('filename=')[1]?.replace(/"/g, '') || 'reporte';
    a.click();
  };
}

/** Enlaza botones CSV / Excel / PDF de un reporte: contenedor con data-reporte. */
export function botonesDescarga(sel, tipo, params, formatos = ['csv', 'xlsx', 'pdf']) {
  const el = $(sel);
  const txt = { csv: 'CSV', xlsx: 'Excel', pdf: 'PDF' };
  if (S.descargaLocal) {
    formatos = formatos.filter((f) => f !== 'pdf');
    el.innerHTML = S.descargaLocal.disponible ? formatos.map((f) => `<a class="boton" href="#" data-f="${f}">${txt[f]}</a>`).join(' ') : '';
    el.querySelectorAll('a').forEach((a) => { a.onclick = (ev) => { ev.preventDefault(); S.descargaLocal(tipo, a.dataset.f, params()); }; });
    return;
  }
  el.innerHTML = formatos.map((f) => `<a class="boton" href="#" data-f="${f}">${txt[f]}</a>`).join(' ');
  el.querySelectorAll('a').forEach((a) => { a.onclick = descargar(() => `/reportes/${tipo}.${a.dataset.f}?` + qs(params())); });
}

export function alerta(m) { console.warn(m); const p = $('#aviso'); p.dataset.msg = m; p.textContent = m; }
export const puede = (p) => S.yo && S.yo.permisos.includes(p);
export const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
export const chip = (n) => `<span class="chip ${n}">${NIVEL_TXT[n] || n}</span>`;
export function tabla(cab, filas) {
  return `<div class="tabla"><table><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${
    filas.map((f) => `<tr>${f.map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** Inicio (domingo) de la semana epidemiológica del MINSA. Acepta ('2026-SE07') o (2026, 7). */
export function inicioSemanaEpi(a, w) {
  if (typeof a === 'string') [a, w] = a.split('-SE').map(Number);
  const e1 = new Date(Date.UTC(a, 0, 1)); const dia = e1.getUTCDay();
  const ini = new Date(e1); ini.setUTCDate(1 + (dia <= 3 ? -dia : 7 - dia));
  ini.setUTCDate(ini.getUTCDate() + 7 * (w - 1));
  return ini.toISOString().slice(0, 10);
}
/** Número de semanas epidemiológicas del año (52 o 53). */
export function semanasDelAnio(a) {
  return Math.round((Date.parse(inicioSemanaEpi(a + 1, 1)) - Date.parse(inicioSemanaEpi(a, 1))) / 6048e5);
}

/** Días efectivos de anticipación del horizonte h, contados desde la fecha real de emisión (V01.1). */
export function diasH(h) {
  const d = S.pron?.ejecucion?.horizontes_dias_efectivos;
  return d && d[h] !== undefined ? d[h] : h * 7;
}
