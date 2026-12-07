// Página /instalar: botón de instalación de la PWA (Android y PC con Chrome/Edge) e indicaciones para iPhone.
(function () {
  const $ = (s) => document.querySelector(s);
  const link = location.origin + '/instalar';
  $('#link').textContent = link; $('#link').href = link;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let aviso = null;
  const estado = (t) => { $('#estado').textContent = t; };
  if (instalada) estado('Ya está abierta como aplicación instalada.');
  else if (ios) estado('En iPhone se instala desde Safari: Compartir → Agregar a pantalla de inicio.');
  else setTimeout(() => { if (!aviso) estado('Si el botón no aparece, use el menú del navegador → «Instalar aplicación» o «Agregar a la pantalla principal».'); }, 2500);
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); aviso = e;
    $('#instalar').hidden = false; estado('Este navegador permite instalarla con un toque.');
  });
  $('#instalar').addEventListener('click', async () => {
    if (!aviso) return;
    aviso.prompt();
    const r = await aviso.userChoice.catch(() => ({}));
    aviso = null; $('#instalar').hidden = true;
    estado(r.outcome === 'accepted' ? 'Instalada: busque el ícono DENGUE PREDICT IA.' : 'Instalación cancelada. Puede volver a intentarlo recargando la página.');
  });
  addEventListener('appinstalled', () => estado('Instalada: busque el ícono DENGUE PREDICT IA.'));
})();
