// Prueba la app publicada en GitHub Pages con Chrome real: manifest, service worker, instalabilidad e íconos.
const { chromium, devices } = require('playwright');
const URL_APP = process.argv[2] || 'https://rezavalas.github.io/dengue-predict-app/';
(async () => {
  for (const [nombre, opciones] of [['PC', { viewport: { width: 1280, height: 900 } }], ['Android', devices['Pixel 7']]]) {
    // perfil normal (no incógnito): Chrome no instala apps en incógnito
    const ctx = await chromium.launchPersistentContext(`/tmp/perfil-${nombre}-${Date.now()}`, { ...opciones, headless: true });
    const p = ctx.pages()[0] || await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    p.on('response', (r) => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.url()}`); });
    await p.goto(URL_APP, { waitUntil: 'load' }); await p.waitForTimeout(8000);
    const cdp = await ctx.newCDPSession(p);
    const inst = await cdp.send('Page.getInstallabilityErrors').catch((e) => ({ error: e.message }));
    const man = await cdp.send('Page.getAppManifest').catch((e) => ({ error: e.message }));
    const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? { scope: r.scope, activo: !!r.active, estado: r.active?.state || r.installing?.state || r.waiting?.state } : null; });
    const bip = await p.evaluate(() => !!window.__bip);
    const barra = await p.evaluate(() => document.getElementById('tb-app-inst')?.innerText || null);
    console.log(`\n===== ${nombre} =====`);
    console.log('installabilityErrors:', JSON.stringify(inst));
    console.log('manifest url:', man.url, 'errores:', JSON.stringify(man.errors));
    console.log('manifest:', (man.data || '').slice(0, 900));
    console.log('service worker:', JSON.stringify(sw));
    console.log('beforeinstallprompt recibido:', bip, '· barra:', barra);
    for (const ic of ['iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-maskable-512.png', 'manifest.webmanifest', 'sw.js']) {
      const r = await p.request.get(new URL(ic, URL_APP).href); console.log('GET', ic, r.status(), r.headers()['content-type']);
    }
    console.log('errores:', errs.length ? errs.join('\n') : 'ninguno');
    await p.screenshot({ path: `captura-${nombre}.png` });
    await ctx.close();
  }
})();
