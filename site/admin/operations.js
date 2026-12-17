import { contactResponses } from './continuity-model.js';
import { createDashboard } from './dashboard.js';
import { agruparPorCampanha, cliqueDoAnuncio, nomeCampanha } from './origem-campanha.js';

const stages = [
  ['novo', 'Novo'], ['em_contato', 'Em contato'], ['agendado', 'Avaliação agendada'],
  ['concluido', 'Convertido'], ['perdido', 'Perdido'],
];
const stageName = Object.fromEntries(stages);
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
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
const csv = (value) => { const text=String(value??''); return `"${(/^[=+@\-\t\r]/.test(text)?"'"+text:text).replace(/"/g,'""')}"`; };

export function initOperations({ supabase, refresh, activatePanel, getSession }) {
  let leads = [];
  let campaigns = [];
  let selectedId = null;
  let tab = 'dados';
  let agendaDate = new Date();
  let agendaMode = 'week';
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
    ['ops-dashboard','pipeline-board','evaluations-list','patients-list','agenda-calendar','agenda-list','origins-list','reports-content'].forEach((id) => {
      const target = document.getElementById(id);
      if (target) target.innerHTML = notice + (id === 'ops-dashboard' ? '<button type="button" class="button" data-dashboard-action="refresh">Tentar novamente</button><p id="dashboard-feedback" role="status"></p>' : '');
    });
  }
  function renderAll() {
    renderDashboard(); renderPipeline(); renderEvaluations(); renderPatients(); renderAgenda();
    renderCampaigns(); renderOrigins(); renderReports();
    if (selectedId && document.querySelector('#ops-lead-detail').open) renderDetail();
  }
  function activate(section) {
    if (section === 'campanhas-crm') void loadCampaigns();

    if (loadError) return;
    if (section === 'pipeline') renderPipeline();
    if (section === 'relatorios') renderReports();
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
  function filteredPipeline() {
    const term = document.querySelector('#pipeline-search').value.trim().toLowerCase();
    const unit = document.querySelector('#pipeline-unit').value;
    return leads.filter((lead) => (unit === 'all' || lead.unit === unit) && (!term || [lead.name, lead.phone, interest(lead)].join(' ').toLowerCase().includes(term)));
  }
  function renderPipeline() {
    const filtered = filteredPipeline();
    document.querySelector('#pipeline-board').innerHTML = stages.map(([status, label]) => {
      const items = filtered.filter((lead) => (lead.pipeline_status || 'novo') === status);
      return `<div class="pipeline-column" data-drop-stage="${status}"><div class="pipeline-column__head"><h3>${label}</h3><span>${items.length}</span></div><div class="pipeline-column__cards">${items.map((lead) => `<button type="button" draggable="true" class="pipeline-card" data-open-lead="${safe(lead.id)}" data-drag-lead="${safe(lead.id)}"><span class="ops-avatar">${safe(lead.name?.[0] || '?')}</span><strong>${safe(lead.name)}</strong><small>${safe(interest(lead))} · ${safe(lead.unit || 'Sem unidade')}</small><time>${safe(date(lead.created_at))}</time></button>`).join('') || '<p class="pipeline-empty">Solte um lead aqui</p>'}</div></div>`;
    }).join('');
  }
  function renderEvaluations() {
    const scheduled = leads.filter((l) => l.appointment_at && !['perdido'].includes(l.pipeline_status)).sort((a,b) => new Date(a.appointment_at) - new Date(b.appointment_at));
    document.querySelector('#evaluations-list').innerHTML = scheduled.length ? scheduled.map((lead) => `<button type="button" class="ops-list-row" data-open-lead="${safe(lead.id)}"><span><strong>${safe(lead.name)}</strong><small>${safe(interest(lead))} · ${safe(lead.unit || 'Unidade a definir')}</small></span><span>${safe(date(lead.appointment_at))}</span><em>${safe(stageName[lead.pipeline_status || 'novo'])}</em></button>`).join('') : empty('Nenhuma avaliação agendada', 'Abra a ficha de um lead e registre o horário combinado.');
  }
  function renderPatients() {
    const patientLeads = leads.filter((l) => ['appointment','patient','contact'].includes(l.lead_type));
    document.querySelector('#patients-list').innerHTML = patientLeads.length ? patientLeads.map((lead) => `<button type="button" class="ops-list-row" data-open-lead="${safe(lead.id)}"><span><strong>${safe(lead.name)}</strong><small>${safe(interest(lead))} · ${safe(lead.unit || 'Sem unidade')} · ${safe(origin(lead))}</small></span><em>${safe(stageName[lead.pipeline_status || 'novo'])}</em></button>`).join('') : empty('Nenhum contato de paciente ainda');
  }
  function renderAgenda() {
    const heading=document.querySelector('#agenda-month');
    if (!document.querySelector('#agenda-mode')) heading.parentElement.insertAdjacentHTML('beforeend','<button type="button" class="small-action" id="agenda-today">Hoje</button><select id="agenda-mode" aria-label="Visualização da agenda"><option value="week">Semana</option><option value="month">Mês</option></select>');
    document.querySelector('#agenda-prev').setAttribute('aria-label',agendaMode==='week'?'Semana anterior':'Mês anterior');
    document.querySelector('#agenda-next').setAttribute('aria-label',agendaMode==='week'?'Próxima semana':'Próximo mês');
    if(agendaMode==='week'){renderWeek();return;}

    const year = agendaDate.getFullYear(), month = agendaDate.getMonth();
    document.querySelector('#agenda-month').textContent = monthName.format(agendaDate);
    const start = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const scheduled = leads.filter((l) => l.appointment_at && new Date(l.appointment_at).getMonth() === month && new Date(l.appointment_at).getFullYear() === year);
    const cells = Array.from({ length: start }, () => '<span class="agenda-day is-blank"></span>');
    for (let day = 1; day <= days; day++) {
      const items = scheduled.filter((l) => new Date(l.appointment_at).getDate() === day);
      cells.push(`<div class="agenda-day${items.length ? ' has-items' : ''}"><strong>${day}</strong>${items.slice(0, 3).map((l) => `<button type="button" data-open-lead="${safe(l.id)}" title="${safe(l.name)}">${safe(new Date(l.appointment_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))} ${safe(l.name)}</button>`).join('')}${items.length > 3 ? `<small>+${items.length - 3}</small>` : ''}</div>`);
    }
    document.querySelector('#agenda-calendar').innerHTML = '<div class="agenda-weekdays"><span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span></div><div class="agenda-grid">' + cells.join('') + '</div>';
    document.querySelector('#agenda-list').innerHTML = scheduled.length ? scheduled.sort((a,b) => new Date(a.appointment_at) - new Date(b.appointment_at)).map((l) => `<button type="button" class="ops-list-row" data-open-lead="${safe(l.id)}"><span><strong>${safe(l.name)}</strong><small>${safe(l.unit || 'Unidade a definir')} · ${safe(interest(l))}</small></span><span>${safe(date(l.appointment_at))}</span></button>`).join('') : empty('Sem avaliações neste mês');
  }
  function renderWeek() {
    const monday=new Date(agendaDate.getFullYear(),agendaDate.getMonth(),agendaDate.getDate());
    monday.setDate(monday.getDate()-((monday.getDay()+6)%7));
    const week=Array.from({length:7},(_,i)=>new Date(monday.getFullYear(),monday.getMonth(),monday.getDate()+i));
    const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const clinicKey=v=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
    const hour=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date(v));
    const selected=leads.filter(l=>l.appointment_at&&week.some(d=>key(d)===clinicKey(l.appointment_at))).sort((a,b)=>new Date(a.appointment_at)-new Date(b.appointment_at));
    document.querySelector('#agenda-month').textContent=`${dateOnly.format(week[0])} — ${dateOnly.format(week[6])}`;
    const hours=selected.map(l=>Number(hour(l.appointment_at).split(':')[0]));
    const from=Math.min(8,...hours),to=Math.max(18,...hours);
    document.querySelector('#agenda-calendar').innerHTML=`<p class="ops-muted">Horários de Brasília · Selecione uma avaliação para abrir a ficha.</p><div class="vert-time-week"><header>Hora</header>${week.map(d=>`<header class="${key(d)===clinicKey(new Date())?'is-today':''}">${safe(new Intl.DateTimeFormat('pt-BR',{weekday:'short'}).format(d))}<strong>${d.getDate()}</strong></header>`).join('')}${Array.from({length:to-from+1},(_,i)=>{const h=from+i;return `<div class="vert-hour-label">${String(h).padStart(2,'0')}:00</div>${week.map(d=>`<div class="vert-hour-slot">${selected.filter(l=>clinicKey(l.appointment_at)===key(d)&&Number(hour(l.appointment_at).split(':')[0])===h).map(l=>`<button type="button" class="vert-time-event" data-open-lead="${safe(l.id)}"><time>${safe(hour(l.appointment_at))}</time><strong>${safe(l.name)}</strong><small>${safe(interest(l))}</small><small>${safe(l.unit||'A definir')}</small></button>`).join('')}</div>`).join('')}`;}).join('')}</div>`;
    document.querySelector('#agenda-list').innerHTML=selected.length?selected.map(l=>`<button type="button" class="ops-list-row" data-open-lead="${safe(l.id)}"><span><strong>${safe(l.name)}</strong><small>${safe(l.unit||'Unidade a definir')}</small></span><span>${safe(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(l.appointment_at)))}</span></button>`).join(''):empty('Nenhuma avaliação nesta semana');
  }
  document.addEventListener('change',event=>{if(event.target.id==='agenda-mode'){agendaMode=event.target.value;renderAgenda();}});
  document.addEventListener('click',event=>{if(event.target.closest('#agenda-today')){agendaDate=new Date();renderAgenda();}});
  async function loadCampaigns() {
    const { data, error } = await supabase.from('site_campaigns').select('id,name,slug,destination,status,created_at').order('created_at',{ascending:false});
    if (error) { document.querySelector('#campaign-list').innerHTML = empty('Não foi possível carregar campanhas', error.message); return; }
    campaigns = data || []; renderCampaigns();
  }
  function campaignLink(c) {
    const path = c.destination === 'digital_card' ? '/cartao/' : '/';
    return `${window.location.origin}${path}?utm_source=${encodeURIComponent(c.slug)}&utm_medium=campaign&utm_campaign=${encodeURIComponent(c.slug)}`;
  }
  let campaignStatus='all';
  function renderCampaigns() {
    const shown=campaigns.filter(c=>campaignStatus==='all'||c.status===campaignStatus);
    document.querySelector('#campaign-list').innerHTML=`<div class="ws-toolbar"><label>Status<select id="vert-campaign-status"><option value="all"${campaignStatus==='all'?' selected':''}>Todos os status</option><option value="active"${campaignStatus==='active'?' selected':''}>Ativas</option><option value="paused"${campaignStatus==='paused'?' selected':''}>Pausadas</option></select></label></div><div class="ws-table-wrap"><table class="ws-table"><thead><tr><th>Nome da campanha</th><th>Destino</th><th>Contatos</th><th>Agendamentos</th><th>Status</th><th>Ações</th></tr></thead><tbody>${shown.map(c=>{const attributed=leads.filter(l=>l.utm_campaign===c.slug||origin(l)===c.slug);return `<tr><td><strong>${safe(c.name)}</strong><small>${safe(c.slug)}</small></td><td>${c.destination==='digital_card'?'Cartão digital':'Site institucional'}</td><td class="vert-number">${attributed.length}</td><td class="vert-number">${attributed.filter(l=>l.appointment_at).length}</td><td><span class="ops-pill">${c.status==='active'?'Ativa':'Pausada'}</span></td><td><div class="vert-inline-actions"><button type="button" class="button button--ghost" data-copy-campaign="${safe(c.id)}">Copiar link</button><button type="button" class="button button--ghost" data-toggle-campaign="${safe(c.id)}">${c.status==='active'?'Pausar':'Ativar'}</button></div></td></tr>`;}).join('')}</tbody></table></div>${shown.length?'':empty('Nenhuma campanha neste filtro','Crie uma campanha ou selecione outro status.')}`;
  }
  document.addEventListener('change',event=>{if(event.target.id==='vert-campaign-status'){campaignStatus=event.target.value;renderCampaigns();}});
  function renderOrigins() {
    const counts = new Map();
    leads.forEach((lead) => counts.set(origin(lead), (counts.get(origin(lead)) || 0) + 1));
    document.querySelector('#origins-list').innerHTML = [...counts].sort((a,b)=>b[1]-a[1]).map(([name,count])=>`<div class="ops-list-row"><span><strong>${safe(name)}</strong><small>${safe(Math.round(count / Math.max(leads.length, 1) * 100))}% dos contatos</small></span><strong>${count} leads</strong></div>`).join('') || empty('Nenhuma origem registrada');
  }
  function reportLeads() {
    const value = document.querySelector('#report-period').value;
    if (value === 'all') return leads;
    const since = Date.now() - Number(value) * 86400000;
    return leads.filter((l) => new Date(l.created_at).getTime() >= since);
  }
  function campaignReport(data) {
    const rows = agruparPorCampanha(data);
    if (!rows.length) return '<div class="ops-surface ops-campaign-table"><h3>Campanhas</h3><p class="ops-muted">Os leads que chegarem por links com campanha (utm_campaign) ou anúncios do Google aparecem aqui.</p></div>';
    const lines = rows.map((row) => `<div class="ops-report-row"><span>${safe(row.nome)}<br><small>${row.anuncio} de anúncio · ${row.agendados} agendados</small></span><strong>${row.leads} leads · ${row.convertidos} convertidos</strong></div>`).join('');
    return `<div class="ops-surface ops-campaign-table"><h3>Campanhas</h3>${lines}</div>`;
  }
  function renderReports() {
    const data = reportLeads();
    const categories = [['Paciente', ['appointment','patient','contact']],['Cursos',['formation']],['Locação',['rental']],['Close Friends',['close_friends']]];
    const byStage = stages.map(([status,label])=>`<div class="ops-report-row"><span>${label}</span><strong>${data.filter(l=>(l.pipeline_status||'novo')===status).length}</strong></div>`).join('');
    document.querySelector('#reports-content').innerHTML = `<div class="ops-stat-grid"><div><span>Leads recebidos</span><strong>${data.length}</strong></div><div><span>Em contato</span><strong>${data.filter(l=>l.pipeline_status==='em_contato').length}</strong></div><div><span>Avaliações com data</span><strong>${data.filter(l=>l.appointment_at).length}</strong></div><div><span>Convertidos</span><strong>${data.filter(l=>l.pipeline_status==='concluido').length}</strong></div></div><div class="ops-dashboard-grid"><div class="ops-surface"><h3>Etapas</h3>${byStage}</div><div class="ops-surface"><h3>Interesses</h3>${categories.map(([label,types])=>`<div class="ops-report-row"><span>${label}</span><strong>${data.filter(l=>types.includes(l.lead_type)).length}</strong></div>`).join('')}</div></div>${campaignReport(data)}<p class="ops-muted">Conversão = lead marcado como concluído neste painel. Não representa faturamento ou consulta clínica realizada.</p>`;
  }
  function renderTeam() {
    document.querySelector('#team-list').innerHTML = `<div class="ops-list-row"><span><strong>${safe(getSession()?.user?.email || 'Conta da diretoria')}</strong><small>Conta autenticada · acesso administrativo</small></span><span class="ops-pill">Diretoria</span></div><p class="ops-muted">O acesso ao conteúdo e aos dados dos leads é controlado no banco pela lista de administradores autorizados. Convites de equipe não estão habilitados nesta versão.</p>`;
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
  document.querySelector('#new-campaign').addEventListener('click',()=>document.querySelector('#ops-campaign-dialog').showModal());
  document.querySelector('#ops-campaign-form [name="name"]').addEventListener('input',(event)=>{
    const slug=document.querySelector('#ops-campaign-form [name="slug"]');
    if(slug.dataset.edited==='true')return;
    slug.value=event.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
  });
  document.querySelector('#ops-campaign-form [name="slug"]').addEventListener('input',(event)=>{event.target.dataset.edited='true';});
  document.querySelector('#pipeline-search').addEventListener('input',renderPipeline);
  document.querySelector('#pipeline-unit').addEventListener('change',renderPipeline);
  document.querySelector('#report-period').addEventListener('change',renderReports);
  document.querySelector('#overview-period')?.addEventListener('change',renderDashboard);
  document.querySelector('#agenda-prev').addEventListener('click',()=>{ agendaDate=agendaMode==='week'?new Date(agendaDate.getFullYear(),agendaDate.getMonth(),agendaDate.getDate()-7):new Date(agendaDate.getFullYear(),agendaDate.getMonth()-1,1);renderAgenda(); });
  document.querySelector('#agenda-next').addEventListener('click',()=>{ agendaDate=agendaMode==='week'?new Date(agendaDate.getFullYear(),agendaDate.getMonth(),agendaDate.getDate()+7):new Date(agendaDate.getFullYear(),agendaDate.getMonth()+1,1);renderAgenda(); });
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-open-lead],[data-go],[data-detail-tab],[data-copy-campaign],[data-toggle-campaign],[data-task-delete]');
    if (!target) return;
    if (target.dataset.openLead) { await openDetail(target.dataset.openLead); if (target.dataset.focusAppointment) document.querySelector('#ops-appointment-input')?.focus(); return; }
    if (target.dataset.go) { activatePanel(target.dataset.go,true); if (target.hasAttribute('data-followups')) { document.querySelector('#lead-stage-filter').value='followup'; document.querySelector('#lead-stage-filter').dispatchEvent(new Event('change')); } return; }
    if (target.dataset.detailTab) { tab=target.dataset.detailTab; renderDetail(); if (target.hasAttribute('data-focus-appointment')) document.querySelector('#ops-appointment-input')?.focus(); return; }
    if (target.dataset.copyCampaign) { const c=campaigns.find(x=>x.id===target.dataset.copyCampaign); if(c) { try { await navigator.clipboard.writeText(campaignLink(c)); target.textContent='Copiado'; } catch { window.prompt('Copie o link:',campaignLink(c)); } } return; }
    if (target.dataset.toggleCampaign) { const c=campaigns.find(x=>x.id===target.dataset.toggleCampaign); if(!c)return; const {error}=await supabase.from('site_campaigns').update({status:c.status==='active'?'paused':'active',updated_at:new Date().toISOString()}).eq('id',c.id); if(error)window.alert(error.message);else void loadCampaigns(); return; }
    if (target.dataset.taskDelete) { const {error}=await supabase.from('site_lead_tasks').delete().eq('id',target.dataset.taskDelete); if(error)window.alert(error.message);else renderDetail(); }
  });
  document.querySelector('#pipeline-board').addEventListener('dragstart',(event)=>{const id=event.target.closest('[data-drag-lead]')?.dataset.dragLead;if(id)event.dataTransfer.setData('text/plain',id);});
  document.querySelector('#pipeline-board').addEventListener('dragover',(event)=>{if(event.target.closest('[data-drop-stage]'))event.preventDefault();});
  document.querySelector('#pipeline-board').addEventListener('drop',async(event)=>{const stage=event.target.closest('[data-drop-stage]')?.dataset.dropStage,id=event.dataTransfer.getData('text/plain');if(!stage||!id||!stageName[stage])return;event.preventDefault();try{await updateLead(id,{pipeline_status:stage});}catch(e){window.alert(e.message);}});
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
    feedback.textContent='';document.querySelector('#ops-new-lead').close();await refresh();activatePanel('pipeline',true);
  });
  document.querySelector('#ops-campaign-form').addEventListener('submit',async(event)=>{
    event.preventDefault();const form=event.target,data=new FormData(form),feedback=document.querySelector('#ops-campaign-feedback');
    const button=form.querySelector('button[type="submit"]');button.disabled=true;feedback.textContent='Salvando…';
    const {error}=await supabase.from('site_campaigns').insert({name:String(data.get('name')).trim(),slug:String(data.get('slug')).trim().toLowerCase(),destination:data.get('destination')});
    button.disabled=false;if(error){feedback.textContent=error.message;return;}form.reset();form.elements.slug.dataset.edited='false';feedback.textContent='';document.querySelector('#ops-campaign-dialog').close();void loadCampaigns();
  });
  document.querySelector('#report-export').addEventListener('click',()=>{
    const data=reportLeads(),header=['Nome','Telefone','Interesse','Unidade','Origem','Etapa','Recebido em','Avaliação','Responsável'];
    const rows=data.map(l=>[l.name,l.phone,interest(l),l.unit,origin(l),stageName[l.pipeline_status||'novo'],l.created_at,l.appointment_at,l.assigned_to]);
    const url=URL.createObjectURL(new Blob(['\uFEFF'+[header,...rows].map(row=>row.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`relatorio-vert-${new Date().toISOString().slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  renderAll();
  return { setLeads, setError, activate, loadCampaigns, renderAll };
}

