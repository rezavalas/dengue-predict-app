import { $, api, botonesDescarga, chip, esc, pct, puede, tabla } from '../nucleo.js';
import { F, seleccion } from '../filtros.js';

export async function vAlertas() {
  const a = await api('/alertas');
  const sel = new Set(seleccion());
  const l = a.filter((x) => sel.has(x.ubigeo));
  const rev = puede('revisar_alertas');
  $('#t-alertas').innerHTML = l.length ? tabla(['Nivel', 'Distrito', 'Semana', 'Probabilidad', 'Justificación', 'Estado', rev ? 'Revisión' : ''],
    l.map((x) => [chip(x.nivel), `${esc(x.distrito)}<br><small>${esc(x.provincia)}, ${esc(x.departamento)}</small>`, `${x.semana_objetivo}<br><small>${x.horizonte_dias} días</small>`,
      pct(x.prob_brote), esc(x.justificacion), `${esc(x.estado)}${x.revisado_por ? `<br><small>${esc(x.revisado_por)}: ${esc(x.revision)}</small>` : ''}`,
      rev ? `<button data-id="${x.id}" data-e="aprobada_interna">Aprobar (interna)</button> <button data-id="${x.id}" data-e="descartada" class="sec2">Descartar</button>` : '']))
    : '<p class="nota">Sin alertas en la selección.</p>';
  document.querySelectorAll('#t-alertas button').forEach((b) => { b.onclick = async () => {
    const nota = prompt('Motivo de la revisión (queda en la auditoría):') || '';
    await api('/alertas/' + b.dataset.id, { method: 'PATCH', json: { estado: b.dataset.e, revision: nota } });
    vAlertas(); }; });
  botonesDescarga('#a-desc', 'alertas', () => ({ departamento: F().departamento }));
}
