import { contactResponses } from './continuity-model.js';
import { createDashboard } from './dashboard.js';
import { cliqueDoAnuncio, nomeCampanha } from './origem-campanha.js';

const stages = [
  ['novo', 'Novo'], ['em_contato', 'Em contato'], ['agendado', 'Avaliação agendada'],
  ['concluido', 'Convertido'], ['perdido', 'Perdido'],
];
const stageName = Object.fromEntries(stages);
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const safe = (value = '') => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const phone = (value) => String(value || '').replace(/\D/g, '');
const date = (value) => value ? dateTime.format(new Date(value)) : 'Não definido';
const origin = (lead) => {
  const raw = String(lead.source_origin || '');
  if (!raw) return 'Direto/antigo';
  return raw.replace(/^(landing|digital_card):/, '').replace(/^source=/, '').split(';')[0] || 'Direto/antigo';
};
const interest = (lead) => lead.course_title || lead.answers?.interesse || lead.button || 'Contato';
const empty = (title, text = '') => `<div class="ops-empty"><strong>${safe(title)}</strong><p>${safe(text)}</p></div>`;

export function initOperations({ supabase, refresh, activatePanel }) {
  let leads = [];
  let selectedId = null;
  let tab = 'dados';
  let loadError = null;
  const dashboard = createDashboard({ getLeads: () => leads, refresh, hasError: () => Boolean(loadError) });

  function setLeads(value) {
    loadError = null;
    leads = value || [];
    renderAll();
  }
  function setError(message) {
    loadError = message;
    const notice = empty('Não foi possível carregar os dados', message);
    ['ops-dashboard','evaluations-list'].forEach((id) => {
      const target = document.getElementById(id);
      if (target) target.innerHTML = notice + (id === 'ops-dashboard' ? '<button type="button" class="button" data-dashboard-action="refresh">Tentar novamente</button><p id="dashboard-feedback" role="status"></p>' : '');
    });
  }
  function renderAll() {
    renderDashboard(); renderEvaluations();
    if (selectedId && document.querySelector('#ops-lead-detail').open) renderDetail();
  }
  async function updateLead(id, changes) {
    const { data, error } = await supabase.from('digital_card_leads')
      .update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).select('id').single();
    if (error || !data) throw new Error(error?.message || 'Não foi possível salvar este lead.');
    leads = leads.map((lead) => lead.id === id ? { ...lead, ...changes } : lead);
    renderAll();
    void refresh();
  }
  function renderDashboard() { dashboard.render(); }
  function renderEvaluations() {
    const scheduled = leads.filter((l) => l.appointment_at && !['perdido'].includes(l.pipeline_status)).sort((a,b) => new Date(a.appointment_at) - new Date(b.appointment_at));
    document.querySelector('#evaluations-list').innerHTML = scheduled.length ? scheduled.map((lead) => `<button type="button" class="ops-list-row" data-open-lead="${safe(lead.id)}"><span><strong>${safe(lead.name)}</strong><small>${safe(interest(lead))} · ${safe(lead.unit || 'Unidade a definir')}</small></span><span>${safe(date(lead.appointment_at))}</span><em>${safe(stageName[lead.pipeline_status || 'novo'])}</em></button>`).join('') : empty('Nenhuma avaliação agendada', 'Abra a ficha de um lead e registre o horário combinado.');
  }
  function campaignBlock(lead) {
    const click = cliqueDoAnuncio(lead);
    const items = [
      ['Campanha', nomeCampanha(lead)], ['Meio', lead.utm_medium], ['Conteúdo do anúncio', lead.utm_content], ['Termo', lead.utm_term],
    ].filter(([, value]) => value);
    if (!items.length && !click && !lead.entry_page) return '';
    const fields = items.map(([label, value]) => `<div><small>${label}</small><strong>${safe(value)}</strong></div>`).join('');
    const clickField = click ? `<div class="ops-data-wide"><small>Clique do Google Ads (${lead.gclid ? 'gclid' : lead.gbraid ? 'gbraid' : 'wbraid'})</small><strong class="ops-break">${safe(click)}</strong></div>` : '';
    const pageField = lead.entry_page ? `<div><small>Página de entrada</small><strong>${safe(lead.entry_page)}</strong></div>` : '';
    return `<h4 class="ops-subtitle">Origem da campanha</h4><div class="ops-data-grid">${fields}${pageField}${clickField}</div>`;
  }
  function responsePanel(lead){const rows=contactResponses(lead);return `<section class="ops-contact-panel ops-contact-responses"><h3>Respostas do formulário</h3>${rows.length?`<dl class="ops-response-list">${rows.map(r=>`<div><dt>${safe(r.label)}</dt><dd>${safe(r.value)}</dd></div>`).join('')}</dl>`:empty('Sem respostas adicionais neste contato')}<div class="ops-contact-tags"><strong>Etiquetas</strong>${Array.isArray(lead.tags)&&lead.tags.length?lead.tags.map(t=>`<span class="ops-pill">${safe(t)}</span>`).join(''):'<span>Nenhuma etiqueta</span>'}${lead.marked?'<span class="ops-pill">Contato marcado</span>':''}</div></section>`;}
  function noteForm(lead) {
    return `<form id="ops-note-form"><label class="ops-note-label">Anotações da equipe<textarea name="internal_notes" rows="8" maxlength="2000" placeholder="Registre o que foi combinado e o próximo passo">${safe(lead.internal_notes||'')}</textarea></label><p class="ops-feedback" role="status"></p><button type="submit" class="button">Salvar nota</button></form>`;
  }
  function activityRow(item) {
    return `<div class="ops-timeline"><time>${safe(date(item.created_at))}</time><strong>${safe(({created:'Contato recebido',stage:'Etapa alterada',appointment:'Avaliação atualizada',note:'Nota registrada',auto:'Atualizado automaticamente'})[item.kind]||item.kind)}</strong><p>${safe(item.kind==='stage' ? stageName[item.detail]||item.detail : item.detail||'')}</p></div>`;
  }
  async function openDetail(id) {
    selectedId = id; tab = 'dados';
    document.querySelector('#ops-lead-detail').showModal();
    renderDetail();
  }
  async function renderDetail() {
    const lead = leads.find((l) => l.id === selectedId);
    if (!lead) return;
    document.querySelector('#ops-detail-title').textContent = lead.name;
    document.querySelector('#ops-lead-detail .eyebrow').textContent = 'Contatos / Ficha do contato';
    document.querySelector('[data-detail-tab="dados"]').textContent = 'Resumo';
    document.querySelector('#ops-detail-subtitle').textContent = `${interest(lead)} · ${lead.unit || 'Sem unidade'} · recebido em ${date(lead.created_at)}`;
    document.querySelector('#ops-detail-actions').innerHTML = `<a href="https://wa.me/${phone(lead.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a><a href="tel:${phone(lead.phone)}">Ligar</a><button type="button" data-detail-tab="dados" data-focus-appointment>Agendar</button>`;
    document.querySelectorAll('.ops-tabs button').forEach((b)=>b.classList.toggle('is-active',b.dataset.detailTab===tab));
    const body = document.querySelector('#ops-detail-body');
    if (tab === 'dados') {
      const localTime = lead.appointment_at ? new Date(new Date(lead.appointment_at).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
      body.innerHTML = `<div class="ops-contact-summary"><section class="ops-contact-panel"><h3>Dados do contato</h3><div class="ops-data-grid"><div><small>Telefone</small><strong>${safe(lead.phone)}</strong></div><div><small>Interesse</small><strong>${safe(interest(lead))}</strong></div><div><small>Unidade</small><strong>${safe(lead.unit || 'A definir')}</strong></div><div><small>Origem</small><strong>${safe(origin(lead))}</strong></div><div><small>Profissão</small><strong>${safe(lead.profession || 'Não informada')}</strong></div><div><small>Instagram</small><strong>${safe(lead.instagram_handle || 'Não informado')}</strong></div></div>${campaignBlock(lead)}<form id="ops-detail-form"><div class="ops-form-grid"><label>Etapa<select name="pipeline_status">${stages.map(([v,l])=>`<option value="${v}"${(lead.pipeline_status||'novo')===v?' selected':''}>${l}</option>`).join('')}</select></label><label>Próximo retorno<input type="datetime-local" name="next_followup_at" value="${lead.next_followup_at ? new Date(new Date(lead.next_followup_at).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16) : ''}" /></label><label>Data da avaliação<input id="ops-appointment-input" type="datetime-local" name="appointment_at" value="${localTime}" /></label><label>Responsável<input name="assigned_to" maxlength="100" value="${safe(lead.assigned_to||'')}" placeholder="Nome da equipe" /></label></div><p class="ops-feedback" id="ops-detail-feedback" role="status"></p><button class="button" type="submit">Salvar atendimento</button></form></section><section class="ops-contact-panel"><h3>Histórico recente</h3><div id="ops-summary-history" aria-live="polite">Carregando…</div></section><section class="ops-contact-panel"><h3>Notas internas</h3>${noteForm(lead)}</section>${responsePanel(lead)}</div>`;
      const { data, error } = await supabase.from('site_lead_activity').select('kind,detail,created_at').eq('lead_id',lead.id).order('created_at',{ascending:false}).limit(8);
      if (selectedId !== lead.id || tab !== 'dados') return;
      const history = document.querySelector('#ops-summary-history');
      if (history) history.innerHTML = error ? empty('Histórico indisponível',error.message) : data?.length ? data.map(activityRow).join('') : empty('Contato recebido',date(lead.created_at));
    } else if (tab === 'notas') {
      body.innerHTML = noteForm(lead);
    } else if (tab === 'historico') {
      body.innerHTML = empty('Carregando histórico…');
      const { data,error } = await supabase.from('site_lead_activity').select('kind,detail,created_at').eq('lead_id',selectedId).order('created_at',{ascending:false}).limit(100);
      if (selectedId !== lead.id || tab !== 'historico') return;
      body.innerHTML = error ? empty('Não foi possível carregar',error.message) : (data?.length ? data.map((item)=>`<div class="ops-timeline"><time>${safe(date(item.created_at))}</time><strong>${safe(({created:'Contato recebido',stage:'Etapa alterada',appointment:'Avaliação atualizada',note:'Nota registrada',auto:'Atualizado automaticamente'})[item.kind]||item.kind)}</strong><p>${safe(item.kind==='stage' ? stageName[item.detail]||item.detail : item.detail||'')}</p></div>`).join('') : empty('Nenhuma atualização registrada ainda'));
    } else if (tab === 'tarefas') {
      body.innerHTML = empty('Carregando tarefas…');
      const { data,error } = await supabase.from('site_lead_tasks').select('id,title,due_at,completed_at,created_at').eq('lead_id',selectedId).order('created_at',{ascending:false});
      if (selectedId !== lead.id || tab !== 'tarefas') return;
      body.innerHTML = `<form id="ops-task-form" class="ops-task-form"><input name="title" required minlength="2" maxlength="180" placeholder="Nova tarefa, ex.: confirmar horário" aria-label="Nova tarefa" /><input name="due_at" type="datetime-local" aria-label="Prazo" /><button type="submit" class="button">Adicionar</button></form>${error ? empty('Não foi possível carregar',error.message) : (data?.length ? data.map((item)=>`<div class="ops-task"><label><input type="checkbox" data-task-toggle="${safe(item.id)}" ${item.completed_at?'checked':''} /><span>${safe(item.title)}</span></label><small>${item.due_at ? safe(date(item.due_at)) : 'Sem prazo'}</small><button type="button" data-task-delete="${safe(item.id)}" aria-label="Excluir tarefa">×</button></div>`).join('') : empty('Nenhuma tarefa cadastrada'))}`;
    }
  }
  document.querySelectorAll('[data-close-dialog]').forEach((button)=>button.addEventListener('click',()=>document.getElementById(button.dataset.closeDialog).close()));
  document.querySelectorAll('[data-new-lead]').forEach((button)=>button.addEventListener('click',()=>document.querySelector('#ops-new-lead').showModal()));
  document.querySelector('#overview-period')?.addEventListener('change',renderDashboard);
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-open-lead],[data-go],[data-detail-tab],[data-task-delete]');
    if (!target) return;
    if (target.dataset.openLead) { await openDetail(target.dataset.openLead); if (target.dataset.focusAppointment) document.querySelector('#ops-appointment-input')?.focus(); return; }
    if (target.dataset.go) { activatePanel(target.dataset.go,true); if (target.hasAttribute('data-followups')) { document.querySelector('#lead-stage-filter').value='followup'; document.querySelector('#lead-stage-filter').dispatchEvent(new Event('change')); } return; }
    if (target.dataset.detailTab) { tab=target.dataset.detailTab; renderDetail(); if (target.hasAttribute('data-focus-appointment')) document.querySelector('#ops-appointment-input')?.focus(); return; }
    if (target.dataset.taskDelete) { const {error}=await supabase.from('site_lead_tasks').delete().eq('id',target.dataset.taskDelete); if(error)window.alert(error.message);else renderDetail(); }
  });
  document.querySelector('#ops-lead-detail').addEventListener('submit',async(event)=>{
    event.preventDefault();const form=event.target, data=new FormData(form);let changes;
    if(form.id==='ops-detail-form')changes={pipeline_status:data.get('pipeline_status'),next_followup_at:data.get('next_followup_at')?new Date(data.get('next_followup_at')).toISOString():null,appointment_at:data.get('appointment_at')?new Date(data.get('appointment_at')).toISOString():null,assigned_to:String(data.get('assigned_to')||'').trim()||null};
    else if(form.id==='ops-note-form')changes={internal_notes:String(data.get('internal_notes')||'').trim()||null};
    else if(form.id==='ops-task-form'){const title=String(data.get('title')||'').trim();const {error}=await supabase.from('site_lead_tasks').insert({lead_id:selectedId,title,due_at:data.get('due_at')?new Date(data.get('due_at')).toISOString():null});if(error)window.alert(error.message);else renderDetail();return;}
    else return;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try{await updateLead(selectedId,changes);renderDetail();}catch(e){const feedback=form.querySelector('.ops-feedback');if(feedback)feedback.textContent=e.message;}finally{button.disabled=false;}
  });
  document.querySelector('#ops-lead-detail').addEventListener('change',async(event)=>{const id=event.target.dataset.taskToggle;if(!id)return;const {error}=await supabase.from('site_lead_tasks').update({completed_at:event.target.checked?new Date().toISOString():null}).eq('id',id);if(error){window.alert(error.message);event.target.checked=!event.target.checked;}});
  document.querySelector('#ops-new-lead-form [name="lead_type"]').addEventListener('change',(event)=>{
    const profession=document.querySelector('#ops-new-lead-form [name="profession"]');
    const rental=event.target.value==='rental';
    profession.required=rental;
    profession.querySelector('option[value="Estudante"]').disabled=rental;
    if(rental && profession.value==='Estudante')profession.value='';
  });
  document.querySelector('#ops-new-lead-form').addEventListener('submit',async(event)=>{
    event.preventDefault();const form=event.target,data=new FormData(form),feedback=document.querySelector('#ops-new-lead-feedback');
    const digits=phone(data.get('phone'));if(digits.length<10||digits.length>13){feedback.textContent='Informe um telefone válido com DDD.';return;}
    const kind=String(data.get('lead_type'));
    const profession=String(data.get('profession')||'');
    if(kind==='rental' && !['Dentista','Profissional da saúde'].includes(profession)){feedback.textContent='A locação é exclusiva para dentistas e profissionais da saúde.';return;}
    const payload={nome:String(data.get('name')).trim(),telefone:digits,intencao:({appointment:'avaliacao',formation:'curso',rental:'locacao',close_friends:'close_friends'})[kind],tipo_painel:kind,superficie:'digital_card',unidade:data.get('unit')==='Ribeirão Preto'?'ribeirao-preto':data.get('unit')==='Franca'?'franca':null,profissao:profession||null,respostas:kind==='rental'?{perfil:profession}:{},rotulo:'Cadastro manual',referrer:'painel',consentimento:data.get('consent')==='on'};
    const button=form.querySelector('button[type="submit"]');button.disabled=true;feedback.textContent='Salvando…';
    const {data:result,error}=await supabase.rpc('site_capturar_lead',{p:payload});
    button.disabled=false;if(error||!result?.ok){feedback.textContent=error?.message||`Não foi possível salvar: ${result?.erro||'verifique os dados'}.`;return;}
    form.reset();form.elements.profession.required=false;form.elements.profession.querySelector('option[value="Estudante"]').disabled=false;
    feedback.textContent='';document.querySelector('#ops-new-lead').close();await refresh();activatePanel('contatos',true);
  });
  renderAll();
  return { setLeads, setError, renderAll };
}

