/* Filtros compartidos: territorio, período por fechas o por año y semana epidemiológica, diagnóstico, horizonte. */
import { $, S, esc, inicioSemanaEpi, semanasDelAnio } from './nucleo.js';

export function llenarFiltros(alCambiar) {
  const deps = [...new Set(S.territorios.map((t) => t.departamento))].sort();
  $('#f-dep').innerHTML = '<option value="">Los cuatro</option>' + deps.map((d) => `<option>${d}</option>`).join('');
  actualizarProv();
  const ult = +(S.estado.casos_ultima_semana || '').slice(0, 4) || new Date().getFullYear();
  const anios = []; for (let a = ult + 1; a >= 2000; a--) anios.push(a);
  $('#f-anio').innerHTML = '<option value="">Por fechas</option>' + anios.map((a) => `<option>${a}</option>`).join('');
  // Período inicial: los dos últimos años con datos (no la fecha de hoy: los casos pueden ir atrasados).
  const fin = S.estado.casos_ultima_semana ? inicioSemanaEpi(S.estado.casos_ultima_semana) : new Date().toISOString().slice(0, 10);
  const ini = new Date(fin); ini.setUTCFullYear(ini.getUTCFullYear() - 2);
  $('#f-desde').value = ini.toISOString().slice(0, 10);
  $('#f-dep').onchange = () => { actualizarProv(); alCambiar(); };
  $('#f-prov').onchange = () => { actualizarDist(); alCambiar(); };
  $('#f-anio').onchange = () => { modoAnio(); alCambiar(); };
  ['#f-dist', '#f-desde', '#f-hasta', '#f-sd', '#f-sh', '#f-clas', '#f-h'].forEach((s) => { $(s).onchange = alCambiar; });
  modoAnio();
}
function modoAnio() {
  const a = $('#f-anio').value;
  ['#f-desde', '#f-hasta'].forEach((s) => { $(s).closest('label').hidden = !!a; });
  ['#f-sd', '#f-sh'].forEach((s) => { $(s).closest('label').hidden = !a; });
  if (a) $('#f-sh').max = semanasDelAnio(+a);
}
function actualizarProv() {
  const d = $('#f-dep').value;
  const provs = [...new Set(S.territorios.filter((t) => !d || t.departamento === d).map((t) => t.provincia))].sort();
  $('#f-prov').innerHTML = '<option value="">Todas</option>' + provs.map((p) => `<option>${p}</option>`).join('');
  actualizarDist();
}
function actualizarDist() {
  const d = $('#f-dep').value, p = $('#f-prov').value;
  const ds = S.territorios.filter((t) => (!d || t.departamento === d) && (!p || t.provincia === p));
  $('#f-dist').innerHTML = '<option value="">Todos</option>' + ds.map((t) => `<option value="${t.ubigeo}">${esc(t.distrito)}</option>`).join('');
}

/** Período como fechas de inicio de semana (desde/hasta inclusivas) y etiqueta legible. */
export function periodo() {
  const a = +$('#f-anio').value;
  if (!a) {
    const d = $('#f-desde').value, h = $('#f-hasta').value;
    return { desde: d, hasta: h, etiqueta: `${d || 'inicio'} a ${h || 'último dato'}` };
  }
  const n = semanasDelAnio(a);
  const sd = Math.min(Math.max(+$('#f-sd').value || 1, 1), n), sh = Math.min(Math.max(+$('#f-sh').value || n, sd), n);
  return { desde: inicioSemanaEpi(a, sd), hasta: inicioSemanaEpi(a, sh), etiqueta: `${a}, SE${String(sd).padStart(2, '0')} a SE${String(sh).padStart(2, '0')}` };
}

export const F = () => ({ departamento: $('#f-dep').value, provincia: $('#f-prov').value, ubigeo: $('#f-dist').value,
  ...periodo(), clasificacion: $('#f-clas').value, h: +$('#f-h').value });

/** UBIGEO de los distritos del contexto territorial actual. */
export function seleccion() {
  const f = F();
  return S.territorios.filter((t) => (!f.departamento || t.departamento === f.departamento) &&
    (!f.provincia || t.provincia === f.provincia) && (!f.ubigeo || t.ubigeo === f.ubigeo)).map((t) => t.ubigeo);
}
export function pronSel(h) {
  if (!S.pron) return [];
  const sel = new Set(seleccion());
  return S.pron.pronosticos.filter((p) => sel.has(p.ubigeo) && (!h || p.horizonte === h));
}
