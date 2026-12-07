import { $, api, botonesDescarga, esc, fmt, tabla } from '../nucleo.js';

export async function vDatos() {
  const v = await api('/variables');
  $('#t-variables').innerHTML = tabla(['Grupo', 'Variable', 'Fuente', 'Tipo de dato', 'Unidad', 'Desde', 'Hasta', 'Retraso típico', 'En el modelo'],
    v.variables.map((x) => [x.grupo, `${esc(x.variable)}${x.descripcion ? `<br><small>${esc(x.descripcion)}</small>` : ''}`, esc(x.fuente), x.tipo_dato, esc(x.unidad),
      x.desde, x.hasta + (x.publicacion ? `<br><small>publ. ${x.publicacion}</small>` : '') + (x.corte ? `<br><small>descarga ${x.corte}</small>` : ''),
      x.retraso_dias ? `~${x.retraso_dias} días` : '', x.usada_en_modelo ? 'sí' : 'no']));
  $('#v-nota').textContent = `Software v${v.version_software} · modelo vigente ${v.modelo || '—'} (${v.run_id || 'sin corrida'}). ` +
    'Cada gráfico usa una sola fuente por variable; ERA5-Land es la principal y NASA POWER el respaldo.';
  const c = await api('/calidad/distritos');
  const ins = c.filter((x) => x.informacion_insuficiente);
  $('#q-resumen').textContent = `${ins.length} de ${c.length} distritos con información insuficiente. Se muestran todos; los marcados se interpretan con cautela.`;
  $('#t-calidad').innerHTML = tabla(['Distrito', 'Provincia', 'Departamento', 'Años con población', 'Años con casos', 'Casos totales', 'Semanas de clima', 'Motivos'],
    c.map((x) => [esc(x.distrito), esc(x.provincia), esc(x.departamento), fmt(x.anios_poblacion), fmt(x.anios_con_casos), fmt(x.casos_total), fmt(x.semanas_clima),
      x.motivos ? `<span class="marca-ins">${esc(x.motivos)}</span>` : '✓']));
  botonesDescarga('#v-desc', 'variables', () => ({}), ['csv', 'xlsx']);
  botonesDescarga('#q-desc', 'calidad', () => ({}), ['csv', 'xlsx']);
}
