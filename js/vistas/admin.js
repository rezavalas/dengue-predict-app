import { $, alerta, api, esc, fmt, nombreModelo, tabla } from '../nucleo.js';

export async function vAdmin() {
  const f = await api('/fuentes');
  $('#t-fuentes').innerHTML = tabla(['Fuente', 'Licencia', 'Frecuencia'], f.fuentes.map((x) => [`${esc(x.nombre)}${x.privada ? ' <b>(privada)</b>' : ''}`, esc(x.licencia), esc(x.frecuencia)]));
  $('#t-ingestas').innerHTML = tabla(['Fecha', 'Fuente', 'Estado', 'Filas', 'Errores'], f.ingestas.slice(0, 30).map((x) => [x.fecha, x.fuente_id, x.estado, fmt(x.filas), esc(x.errores)]));
  const e = await api('/ejecuciones');
  $('#t-ejecuciones').innerHTML = tabla(['Emisión', 'Modelo', 'Versión', 'Corte de datos', 'Estado', 'Validación'],
    e.map((x) => [x.fecha_emision, nombreModelo(x.model_id), x.version, x.corte_datos, x.estado, x.estado_validacion]));
  const u = await api('/usuarios');
  $('#t-usuarios').innerHTML = tabla(['Usuario', 'Nombre', 'Rol', 'Ámbito'], u.map((x) => [esc(x.user_id), esc(x.nombre), x.rol, x.ambito]));
  $('#f-usuario [name=rol]').innerHTML = ['investigador', 'autoridad_sanitaria', 'epidemiologo', 'brigada', 'personal_salud', 'ciudadania', 'superadministrador'].map((r) => `<option>${r}</option>`).join('');
  const a = await api('/auditoria');
  $('#t-auditoria').innerHTML = tabla(['Fecha', 'Usuario', 'Rol', 'Evento', 'Detalle', 'Resultado'], a.slice(0, 200).map((x) => [x.fecha, esc(x.user_id), x.rol, x.evento, `<small>${esc(x.detalle)}</small>`, x.resultado]));
}

export function enlazarAdmin() {
  $('#f-carga').onsubmit = async (e) => {
    e.preventDefault();
    $('#carga-res').textContent = 'Procesando…';
    try { const r = await api('/ingestas', { method: 'POST', body: new FormData(e.target) }); $('#carga-res').textContent = `Listo: ${r.filas_agregadas} filas agregadas.`; } catch (err) { $('#carga-res').textContent = 'Error: ' + err.message; }
  };
  $('#b-ejecutar').onclick = async () => {
    try { const r = await api('/modelos/ejecutar', { method: 'POST' }); $('#ejec-res').textContent = r.nota; } catch (err) { $('#ejec-res').textContent = err.message; }
  };
  $('#b-sincronizar').onclick = async () => {
    try { const r = await api('/sincronizar', { method: 'POST' }); $('#ejec-res').textContent = r.nota; } catch (err) { $('#ejec-res').textContent = err.message; }
  };
  $('#f-usuario').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/usuarios', { method: 'POST', json: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); vAdmin(); } catch (err) { alerta(err.message); }
  };
}
