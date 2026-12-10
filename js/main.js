/* DENGUE PREDICT IA · PWA (V01). Módulos ES sin compilación; MapLibre GL y Plotly en web/vendor. */
import { $, S, api, nombreModelo, puede } from './nucleo.js';
import { llenarFiltros } from './filtros.js';
import { vResumen } from './vistas/resumen.js';
import { enlazarMapa, vMapa } from './vistas/mapa.js';
import { vEvolucion } from './vistas/evolucion.js';
import { vComparacion } from './vistas/comparacion.js';
import { enlazarClima, vClima } from './vistas/clima.js';
import { vAlertas } from './vistas/alertas.js';
import { enlazarInvestigacion, vInvestigacion } from './vistas/investigacion.js';
import { vDatos } from './vistas/datos.js';
import { vReal2026 } from './vistas/real2026.js';
import { vProy2027 } from './vistas/proy2027.js';
import { vDinamica } from './vistas/dinamica.js';
import { vAmbiente } from './vistas/ambiente.js';
import { enlazarAdmin, vAdmin } from './vistas/admin.js';

const VISTAS = { resumen: vResumen, mapa: vMapa, evolucion: vEvolucion, comparacion: vComparacion, clima: vClima,
  real2026: vReal2026, proy2027: vProy2027, dinamica: vDinamica, ambiente: vAmbiente, alertas: vAlertas, investigacion: vInvestigacion, datos: vDatos, admin: vAdmin, instalar: async () => {} };

function salir() {
  localStorage.removeItem('dpi_token'); S.token = null;
  $('#app').hidden = true; $('#login').hidden = false; $('#btn-salir').hidden = true;
}
S.alSalir = salir;

function mostrar(v) {
  S.vista = v;
  document.querySelectorAll('#pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.v === v));
  document.querySelectorAll('.vista').forEach((s) => s.classList.toggle('activa', s.id === 'v-' + v));
  refrescar();
}
function refrescar() {
  VISTAS[S.vista]().catch((e) => { console.error(e); $('#aviso').textContent = 'Error: ' + e.message; });
}

async function iniciar() {
  try { S.yo = await api('/auth/yo'); } catch (e) { if (S.local) { $('#aviso').textContent = 'Error: ' + e.message; } else salir(); return; }
  $('#login').hidden = true; $('#app').hidden = false; $('#btn-salir').hidden = !!S.local;
  $('#usuario-nombre').textContent = S.local ? (window.DPI_PWA ? 'Versión pública experimental' : 'Versión para Claude') : `${S.yo.usuario} · ${S.yo.rol.replace('_', ' ')}`;
  document.querySelectorAll('[data-permiso]').forEach((b) => { b.hidden = !puede(b.dataset.permiso); });
  S.estado = await api('/estado');
  const e = S.estado, ej = e.ejecucion_vigente;
  $('#estado-datos').innerHTML = `Casos hasta <b>${e.casos_ultima_semana || 'sin datos'}</b>` +
    (e.casos_estimados ? ` (observados por distrito hasta ${e.casos_fecha_corte ? 'fines de ' + (+e.casos_estimados.desde.slice(0, 4) - 1) : '—'}; ${e.casos_estimados.desde} a ${e.casos_estimados.hasta} <b>estimados</b>)` : ` (descarga ${e.casos_fecha_corte || '—'})`) +
    (ej ? ` · Pronóstico <b>${(ej.estado_validacion || 'experimental').toUpperCase()}</b> ${nombreModelo(ej.model_id)}, emitido ${ej.fecha_emision}` : ' · Sin pronóstico');
  if (e.simulado) { $('#aviso').classList.add('simulado'); $('#aviso').textContent = '⚠ DATOS SIMULADOS para demostración: no representan casos reales. ' + e.aviso; }
  else { $('#aviso').textContent = e.aviso; }
  S.territorios = await api('/territorios');
  llenarFiltros(refrescar);
  if (puede('ver_pronosticos')) {
    S.pron = await api('/pronosticos');
    const dE = S.pron?.ejecucion?.horizontes_dias_efectivos;
    if (dE) [...$('#f-h').options].forEach((o) => { o.textContent = `Semana ${o.value} (${dE[o.value] ?? o.value * 7} días)`; });
    api('/metricas').then((m) => { S.metricas = m; }).catch(() => {});
  }
  mostrar(S.vista);
}

$('#form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    const r = await api('/auth/login', { method: 'POST', json: { usuario: f.get('usuario'), clave: f.get('clave') } });
    S.token = r.token; localStorage.setItem('dpi_token', r.token); iniciar();
  } catch (err) { $('#login-error').textContent = err.message; }
});
$('#btn-salir').onclick = salir;
document.querySelectorAll('#pestanas button').forEach((b) => { b.onclick = () => mostrar(b.dataset.v); });
enlazarMapa(); enlazarClima(refrescar); enlazarInvestigacion(); enlazarAdmin();

if (window.DPI_ESTATICO) {
  // Versión para Claude: sin servidor ni sesión; los datos vienen exportados en datos/.
  document.body.classList.add('estatico');
  import('./estatico.js').then((m) => m.prepararEstatico()).then(iniciar)
    .catch((e) => { $('#aviso').textContent = 'No se pudo abrir la aplicación: ' + e.message; });
} else {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (S.token) iniciar(); else salir();
}
