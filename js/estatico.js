/* Arranque de la versión para Claude: rutas locales, descargas con permiso del visor, botón de instalación y QR. */
import { $, S, alerta } from './nucleo.js';
import { filasReporte, rutaLocal } from './local.js';

const usar = (n) => (window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));

function csvTexto(filas, encabezado) {
  if (!filas.length) return encabezado + 'sin datos\n';
  const cols = Object.keys(filas[0]);
  const celda = (v) => { const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return encabezado + [cols.join(','), ...filas.map((f) => cols.map((c) => celda(f[c])).join(','))].join('\n');
}
function cargarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((ok, mal) => { const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => ok(window.XLSX); s.onerror = () => mal(new Error('no se pudo cargar el generador de Excel')); document.head.appendChild(s); });
}

/** Ícono de la app de escritorio: dentro de la ventana instalada, lo antes posible al cargar (lo pide Claude). */
async function ponerIcono() {
  const desk = await usar('desktop');
  if (!desk?.app?.dock) return;                       // solo existe en la ventana de la app instalada
  const png = await iconoApp();
  for (let i = 0; i < 3; i++) {
    try { const r = await desk.app.dock.setIcon(png); if (r?.written !== false) return; } catch (e) { console.error(e); }
    await new Promise((ok) => setTimeout(ok, 3000));
  }
}

export async function prepararEstatico() {
  if (!window.DPI_PWA) ponerIcono();
  S.local = rutaLocal;
  S.token = 'local';
  $('#login').hidden = true; $('#btn-salir').hidden = true;
  const meta = await fetch('datos/meta.json').then((r) => r.json()).catch(() => ({}));
  const dl = await usar('downloads');
  const descarga = async (tipo, formato, prm) => {
    try {
      const { filas, fuente } = await filasReporte(tipo, prm);
      const nombre = `dengue_predict_${tipo}_${new Date().toLocaleDateString('sv')}`;
      const info = [['Sistema', 'DENGUE PREDICT IA v0.1 (versión para Claude)'], ['Reporte', tipo], ['Fuente', fuente],
        ['Filtros', JSON.stringify(prm)], ['Datos exportados', meta.generado || ''], ['Estado', 'EXPERIMENTAL: no es alerta oficial ni indicación clínica']];
      let data;
      if (formato === 'xlsx') {
        const X = await cargarXLSX(); const wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, X.utils.json_to_sheet(filas), 'datos');
        X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['campo', 'valor'], ...info]), 'metadatos');
        data = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
      } else {
        data = '﻿' + csvTexto(filas, info.map(([k, v]) => `# ${k}: ${v}`).join('\n') + '\n');
      }
      if (dl) await dl.save({ filename: `${nombre}.${formato}`, data });
      else {                                            // app web independiente: descarga normal del navegador
        const tipoMime = formato === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv;charset=utf-8';
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: tipoMime }));
        a.download = `${nombre}.${formato}`; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }
    } catch (e) { if (e?.code !== 'declined') alerta('No se pudo descargar: ' + (e?.message || e?.code || e)); }
  };
  descarga.disponible = true;
  S.descargaLocal = descarga;
  if (window.DPI_PWA) prepararPWA(meta); else prepararInstalacion(meta);
}

/** App web independiente (GitHub Pages): se instala como PWA con su propio ícono, sin Claude. */
function prepararPWA(meta) {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  $('#tab-instalar').hidden = false;
  const url = meta.url || location.href.replace(/[#?].*$/, '');
  $('#i-link').textContent = url; $('#i-link').href = url;
  $('#i-qr').src = 'iconos/qr.svg'; $('#i-qr').hidden = false;
  $('#i-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(url); $('#i-copiar').textContent = 'Link copiado'; } catch (e) { $('#i-copiar').textContent = 'Seleccione el link y cópielo'; }
  };
  document.querySelectorAll('.solo-claude').forEach((e) => { e.hidden = true; });
  document.querySelectorAll('.solo-pwa').forEach((e) => { e.hidden = false; });
  $('#i-datos').textContent = `Datos del ${meta.generado ? meta.generado.slice(0, 10) : '—'}; casos hasta ${meta.casos_ultima_semana || '—'}. La app se actualiza sola al abrirla con internet.`;
  const btn = $('#i-pc'); const nota = $('#i-pc-nota');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ofrecer = () => {
    const ev = window.DPI_AVISO_INSTALAR;
    if (instalada) { btn.hidden = true; nota.textContent = 'Ya está abierta como aplicación instalada.'; return; }
    if (ev) {
      btn.hidden = false; btn.textContent = 'Instalar DENGUE PREDICT IA';
      btn.onclick = async () => { ev.prompt(); const r = await ev.userChoice.catch(() => ({}));
        window.DPI_AVISO_INSTALAR = null; btn.hidden = true;
        nota.textContent = r.outcome === 'accepted' ? 'Instalada: busque el ícono DENGUE PREDICT IA.' : 'Instalación cancelada.'; };
      nota.textContent = '';
    } else {
      btn.hidden = true;
      nota.textContent = ios ? 'En iPhone: Safari → Compartir → «Agregar a inicio».'
        : 'Si no aparece el botón: menú del navegador (⋮) → «Instalar aplicación» o el ícono de instalar en la barra de direcciones.';
    }
  };
  ofrecer();
  addEventListener('dpi-instalable', ofrecer);
  addEventListener('appinstalled', () => { btn.hidden = true; nota.textContent = 'Instalada: busque el ícono DENGUE PREDICT IA.'; });
}

async function prepararInstalacion(meta) {
  $('#tab-instalar').hidden = false;
  const url = meta.url || '';
  $('#i-link').textContent = url || 'El link aparece cuando la aplicación está publicada.';
  if (url) { $('#i-link').href = url; $('#i-qr').src = 'iconos/qr.svg'; $('#i-qr').hidden = false; }
  $('#i-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(url); $('#i-copiar').textContent = 'Link copiado'; } catch (e) { $('#i-copiar').textContent = 'Seleccione el link y cópielo'; }
  };
  $('#i-datos').textContent = `Datos exportados el ${meta.generado ? meta.generado.slice(0, 10) : '—'}; casos hasta ${meta.casos_ultima_semana || '—'}.`;
  const desk = await usar('desktop');
  const btn = $('#i-pc');
  const ofrecer = (st) => {
    if (st === 'opened' || st === 'cancelled') return;
    const abrir = st === 'installed' && desk.install.open;
    if (abrir || st === 'available') {
      btn.hidden = false; btn.textContent = abrir ? 'Abrir la app instalada' : 'Instalar en esta PC';
      btn.onclick = () => desk.install[abrir ? 'open' : 'request']().then(ofrecer, (e) => alerta(e.message));
      $('#i-pc-nota').textContent = '';
    } else {
      btn.hidden = true;
      $('#i-pc-nota').textContent = st === 'installed' ? 'Ya está instalada en esta computadora: ábrala desde sus aplicaciones.'
        : 'El botón aparece al abrir esta página en la app de escritorio de Claude (Windows o Mac).';
    }
  };
  ofrecer(desk?.install ? await desk.install.state().catch(() => 'unavailable') : 'unavailable');
}

function iconoApp() {
  return new Promise((ok, mal) => { const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, 0, 0, 256, 256); ok(c.toDataURL('image/png')); };
    img.onerror = () => mal(new Error('ícono')); img.src = 'iconos/icono-512.png'; });
}
