/* Modo sin servidor (artifact de Claude): responde las mismas rutas de la API con los datos exportados en datos/.
   Lo genera herramientas/exportar_artifact.py; aquí solo se filtra y se agrega en el navegador. */
import { inicioSemanaEpi } from './nucleo.js';

const cache = {};
function cargar(nombre, tipo = 'json') {
  cache[nombre] ||= fetch('datos/' + nombre).then((r) => {
    if (!r.ok) throw new Error(`No se pudo leer ${nombre} (${r.status})`);
    return tipo === 'json' ? r.json() : r.text();
  });
  return cache[nombre];
}
function csv(texto) {
  const [cab, ...filas] = texto.trim().split(/\r?\n/);
  const cols = cab.split(',');
  return filas.map((l) => { const v = l.split(','); const o = {};
    cols.forEach((c, i) => { const x = v[i]; o[c] = x === '' || x === undefined ? null : (c === 'ubigeo' || c === 'c' ? x : +x); }); return o; });
}
const tabla = (nombre) => { cache['t:' + nombre] ||= cargar(nombre, 'text').then(csv); return cache['t:' + nombre]; };

/** [año, semana] epidemiológica de una fecha 'AAAA-MM-DD' (calendario del MINSA). */
export function semanaEpi(fecha) {
  const d = Date.parse(fecha.slice(0, 10));
  let a = +fecha.slice(0, 4);
  if (d < Date.parse(inicioSemanaEpi(a, 1))) a -= 1; else if (d >= Date.parse(inicioSemanaEpi(a + 1, 1))) a += 1;
  return [a, Math.floor((d - Date.parse(inicioSemanaEpi(a, 1))) / 6048e5) + 1];
}
const etiqueta = (a, w) => `${a}-SE${String(w).padStart(2, '0')}`;
const r2 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const inicioCache = {};
const inicio = (a, w) => (inicioCache[a * 100 + w] ||= inicioSemanaEpi(a, w));

async function poblacion() {
  const p = await tabla('poblacion.csv');
  const anios = new Set(p.map((x) => x.anio));
  const idx = {}; p.forEach((x) => { idx[x.ubigeo + '|' + x.anio] = x.habitantes; });
  const ultimo = {}; [...p].sort((a, b) => a.anio - b.anio).forEach((x) => { ultimo[x.ubigeo] = x.habitantes; });
  const anual = anios.size > 1;
  const hab = (ubs, anio) => { let s = 0, n = 0;
    ubs.forEach((u) => { const v = anual ? idx[u + '|' + anio] : ultimo[u]; if (v !== undefined && v !== null) { s += v; n++; } });
    return n ? s : null; };
  return { anual, hab, maxAnio: Math.max(...anios), ultimo };
}

async function territoriosSel(prm) {
  let t = await cargar('territorios.json');
  if (prm.ubigeo) { const s = new Set(prm.ubigeo.split(',')); t = t.filter((x) => s.has(x.ubigeo)); }
  if (prm.departamento) t = t.filter((x) => x.departamento === prm.departamento.toUpperCase());
  if (prm.provincia) t = t.filter((x) => x.provincia === prm.provincia.toUpperCase());
  return t;
}
async function casosFiltrados(ubs, prm) {
  const set = new Set(ubs);
  const cl = prm.clasificacion ? prm.clasificacion[0] : null;
  return (await tabla('casos.csv')).filter((r) => set.has(r.ubigeo) && (!cl || r.c === cl)
    && (!prm.desde || inicio(r.a, r.w) >= prm.desde) && (!prm.hasta || inicio(r.a, r.w) <= prm.hasta));
}

async function casos(prm) {
  const t = await territoriosSel(prm); const ubs = t.map((x) => x.ubigeo);
  const c = await casosFiltrados(ubs, prm);
  const P = await poblacion();
  const ult = P.anual ? P.maxAnio : null;
  const habitantes = P.hab(ubs, ult);
  if (!c.length) return { distritos: t.length, habitantes, serie: [] };
  const porSem = {}; c.forEach((r) => { const k = inicio(r.a, r.w); porSem[k] = (porSem[k] || 0) + r.n; });
  const ks = Object.keys(porSem).sort();
  const serie = []; const den = {};
  const est = (await cargar('estado.json')).casos_estimados;
  // Faltante ≠ cero: tras el último dato y hasta la semana en curso, la semana queda «sin dato» (casos vacío).
  const finDatos = Date.parse(ks[ks.length - 1]);
  const tope = Math.min(Date.now(), prm.hasta ? Date.parse(prm.hasta) : Infinity) - 6 * 864e5;
  for (let d = Date.parse(ks[0]); d <= Math.max(finDatos, tope); d += 6048e5) {
    const f = new Date(d).toISOString().slice(0, 10); const [a, w] = semanaEpi(f);
    if (!(a in den)) den[a] = P.hab(ubs, a);
    const sinDato = d > finDatos;
    const n = sinDato ? null : (porSem[f] || 0);
    const tipo = sinDato ? 'sin_dato' : (est && f >= est.inicio && f <= est.fin ? 'estimado' : 'observado');
    serie.push({ semana: etiqueta(a, w), anio_epi: a, semana_epi: w, inicio_semana: f, casos: n, tipo_dato: tipo, habitantes: den[a],
      incidencia_100k: den[a] && n !== null ? r2(n / den[a] * 1e5) : null, sin_denominador: !den[a] });
  }
  const sin = Object.keys(den).filter((a) => !den[a]).map(Number).sort();
  return { distritos: t.length, habitantes, anio_poblacion: ult,
    poblacion: P.anual ? 'INEI, estimación oficial por año' : 'aproximación 2020 (no oficial)', anios_sin_denominador: sin,
    nota_denominador: sin.length ? `Sin población oficial del INEI para ${sin.join(', ')}: la incidencia de esos años queda vacía.` : null,
    definicion: 'casos notificados (confirmados + probables) salvo filtro de clasificación', casos_estimados: est, serie };
}

async function casosDistritos(prm) {
  const t = await territoriosSel({ departamento: prm.departamento });
  const c = await casosFiltrados(t.map((x) => x.ubigeo), prm);
  const P = await poblacion();
  const agg = {}; c.forEach((r) => { agg[r.ubigeo] = (agg[r.ubigeo] || 0) + r.n; });
  const anio = prm.hasta ? semanaEpi(prm.hasta)[0] : (c.length ? Math.max(...c.map((r) => r.a)) : null);
  return t.map((x) => { const hab = P.hab([x.ubigeo], anio); const n = agg[x.ubigeo] || 0;
    return { ubigeo: x.ubigeo, departamento: x.departamento, provincia: x.provincia, distrito: x.distrito, habitantes: hab,
      anio_poblacion: P.anual ? anio : null, casos: n, incidencia_100k: hab ? r2(n / hab * 1e5) : null, sin_denominador: !hab }; });
}

async function casosDepartamentos(prm) {
  const d = await casosDistritos(prm); const g = {};
  d.forEach((r) => { const x = (g[r.departamento] ||= { departamento: r.departamento, casos: 0, habitantes: 0 });
    x.casos += r.casos; x.habitantes += r.habitantes || 0; });
  return Object.values(g).map((x) => ({ ...x, incidencia_100k: x.habitantes ? r2(x.casos / x.habitantes * 1e5) : null }));
}

const NOTAS = { era5_land: 'ERA5-Land (Copernicus/ECMWF, ~9 km), promedio de las celdas dentro del polígono del distrito. Reanálisis: ~5-6 días de retraso.',
  nasa_power: 'NASA POWER (respaldo, 0,5°) en el centroide del distrito. Reanálisis con ~3-7 días de retraso.' };
async function clima(prm) {
  const m = await cargar('clima_meta.json');
  const filas = (await tabla(`clima_${prm.ubigeo.slice(0, 2)}.csv`)).filter((r) => r.ubigeo === prm.ubigeo)
    .map((r) => ({ ...r, anio_epi: r.a, semana_epi: r.w, inicio_semana: inicio(r.a, r.w) }))
    .filter((r) => (!prm.desde || r.inicio_semana >= prm.desde) && (!prm.hasta || r.inicio_semana <= prm.hasta))
    .sort((x, y) => (x.inicio_semana < y.inicio_semana ? -1 : 1));
  return { fuente: m.fuente, fuente_principal: m.fuente, fuentes_disponibles: [m.fuente], unidades: m.unidades, tipo_dato: 'reanálisis',
    ultima_semana: filas.length ? filas[filas.length - 1].inicio_semana : null,
    nota: (NOTAS[m.fuente] || m.fuente) + ` Temperatura del aire (no LST). En esta versión, clima desde ${m.desde}.`, serie: filas };
}

async function historial(prm) {
  const h = (await cargar('historial.json')).filter((x) => x.ubigeo === prm.ubigeo && (!prm.horizonte || x.horizonte === +prm.horizonte));
  const obs = {}; (await tabla('casos.csv')).forEach((r) => { if (r.ubigeo === prm.ubigeo) { const k = etiqueta(r.a, r.w); obs[k] = (obs[k] || 0) + r.n; } });
  return h.map((x) => ({ ...x, observado: obs[x.semana_objetivo] ?? null }))
    .sort((a, b) => (a.fecha_emision + a.semana_objetivo < b.fecha_emision + b.semana_objetivo ? -1 : 1));
}

const FIJAS = { '/estado': 'estado.json', '/territorios': 'territorios.json', '/mapas/distritos.geojson': 'distritos.geojson',
  '/mapas/conectividad': 'conectividad.json', '/mapas/capas': 'capas.json', '/metricas': 'metricas.json', '/variables': 'variables.json', '/calidad/distritos': 'calidad.json', '/real2026': 'real2026.json', '/dinamica': 'dinamica.json', '/ambiente': 'ambiente.json' };

/** Responde una ruta de la API (/casos?desde=...) con los datos locales. */
export async function rutaLocal(ruta) {
  const [camino, consulta] = ruta.split('?');
  const prm = Object.fromEntries(new URLSearchParams(consulta || ''));
  if (FIJAS[camino]) return cargar(FIJAS[camino]);
  switch (camino) {
    case '/auth/yo': return { usuario: 'vista', rol: 'investigador', ambito: '*', permisos: ['ver_agregados', 'ver_pronosticos', 'investigacion'] };
    case '/casos': return casos(prm);
    case '/casos/distritos': return casosDistritos(prm);
    case '/casos/departamentos': return casosDepartamentos(prm);
    case '/clima': return clima(prm);
    case '/enso': return (await cargar('enso.json')).filter((x) => !prm.desde || x.periodo >= prm.desde)
      .filter((x) => !prm.indice || x.indice === prm.indice);
    case '/pronosticos': { const p = await cargar('pronosticos.json');
      return { ...p, pronosticos: p.pronosticos.filter((x) => (!prm.horizonte || x.horizonte === +prm.horizonte)
        && (!prm.ubigeo || prm.ubigeo.split(',').includes(x.ubigeo))) }; }
    case '/pronosticos/historial': return historial(prm);
    case '/investigacion/rezagos': return { resultados: [] };
    default: throw new Error('Esta consulta no está disponible en la versión para Claude.');
  }
}

/** Filas y fuente de cada reporte descargable. */
export async function filasReporte(tipo, prm) {
  if (tipo === 'casos') return { filas: await casosDistritos(prm), fuente: 'CDC-MINSA, Datos Abiertos; población INEI del año epidemiológico final del período' };
  if (tipo === 'pronosticos') return { filas: (await rutaLocal('/pronosticos?' + new URLSearchParams({ horizonte: prm.horizonte || '' }))).pronosticos
    .filter((x) => !prm.departamento || x.departamento === prm.departamento), fuente: 'Modelo experimental DENGUE PREDICT IA' };
  const m = await cargar('metricas.json');
  if (tipo === 'metricas') return { filas: m.metricas_horizonte || [], fuente: 'Validación retrospectiva por origen móvil' };
  if (tipo === 'umbrales') return { filas: m.comparacion_umbrales || [], fuente: 'Validación retrospectiva por origen móvil' };
  if (tipo === 'calidad') return { filas: await cargar('calidad.json'), fuente: 'Control de calidad de DENGUE PREDICT IA' };
  if (tipo === 'variables') return { filas: (await cargar('variables.json')).variables, fuente: 'Catálogo de variables' };
  throw new Error('Reporte desconocido');
}
