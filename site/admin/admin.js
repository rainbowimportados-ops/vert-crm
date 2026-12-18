import { ADMIN_REDIRECT_URL, loadCardContent, supabase } from '../lib/supabase.js';
import { mountWorkspace, initWorkspace, workspaceSections } from './workspace.js';
import { aplicarPermissoes, carregarPermissoes, nivelDaSecao, podeVer, primeiraSecaoPermitida } from './permissoes.js';
mountWorkspace();

import { initOperations } from './operations.js';
import { initAvisos } from './avisos.js';
import { initGoogleAds } from './google-ads.js';
import { CABECALHO_CSV_CAMPANHA, COLUNAS_CAMPANHA, linhaCsvCampanha, resumoCampanha, textoBuscaCampanha, veioDeAnuncio } from './origem-campanha.js';
import { initTabbar } from './tabbar.js';
// Camada visual no padrão Apple: importada por último para valer sobre as demais folhas.
import './apple.css';

const navIconPaths = {
  'visao-geral':'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  contatos:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
  pipeline:'<path d="M4 4h16v4H4zM5 8l5 6v6l4-2v-4l5-6"/>',
  avaliacoes:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  pacientes:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 7a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4"/>',
  agenda:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  acessos:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3"/>',
  'campanhas-crm':'<path d="M4 10v4h4l9 5V5l-9 5zM8 14l1 6h3m8-10a3 3 0 0 1 0 4"/>',
  origens:'<path d="M4 19 19 4m-8 0h8v8M4 12v7h7"/>',
  relatorios:'<path d="M4 20V10m5 10V4m5 16v-7m5 7V8M3 21h18"/>',
  site:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-14-3h.01m3 0h.01"/>',
  casos:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M7 15l2-2 2 2m2-4 2-2 3 3"/>',
  empresa:'<path d="M4 21V6l8-3 8 3v15M2 21h20M9 21v-7h6v7M8 8h.01M16 8h.01"/>',
  unidades:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  links:'<path d="M10 13a5 5 0 0 0 7 .3l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  formacoes:'<path d="M3 5a9 9 0 0 1 9 2 9 9 0 0 1 9-2v14a9 9 0 0 0-9 2 9 9 0 0 0-9-2zM12 7v14"/>',
  campanhas:'<path d="m12 2 2 7 7 3-7 2-2 8-2-8-7-2 7-3z"/>',
  depoimentos:'<path d="M4 5h16v12H8l-4 4zM8 10h8m-8 3h5"/>',
  resultados:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 5-5 4 4 3-3 6 5"/>',
  avisos:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"/>',
  equipe:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-13 5 2v4a5 5 0 0 1-5 4"/>',
};
document.querySelectorAll('.nav-link[data-section]').forEach((button) => {
  const icon = button.querySelector('span[aria-hidden="true"]');
  const path = navIconPaths[button.dataset.section];
  if (icon && path) icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
});

const loginScreen = document.querySelector('#login-screen');
const passwordSetupScreen = document.querySelector('#password-setup-screen');
const adminApp = document.querySelector('#admin-app');
const loginForm = document.querySelector('#login-form');
const firstAccessButton = document.querySelector('#first-access');
const loginFeedback = document.querySelector('#login-feedback');
const passwordSetupForm = document.querySelector('#password-setup-form');
const passwordSetupFeedback = document.querySelector('#password-setup-feedback');
const contentForm = document.querySelector('#content-form');
const saveButton = document.querySelector('#save');
const saveStatus = document.querySelector('#save-status');
const preview = document.querySelector('#card-preview');

const DEFAULT_IDENTITY_ASSETS = {
  heroImage: '/assets/cartao/dra-anita.webp',
  logoPrimaryDark: new URL('../assets/logo-principal-marrom.jpeg', import.meta.url).href,
  logoPrimaryLight: new URL('../assets/logo-principal-clara.jpeg', import.meta.url).href,
  logoHorizontal: new URL('../assets/logo-secundaria-marrom.jpeg', import.meta.url).href,
};

const IDENTITY_PREVIEW_IDS = {
  heroImage: 'hero-preview',
  logoPrimaryDark: 'logo-primary-dark-preview',
  logoPrimaryLight: 'logo-primary-light-preview',
  logoHorizontal: 'logo-horizontal-preview',
};

let session = null;
let content = null;
let dirty = false;
let loadingAdmin = false;
let contactLeads = [];
let formationLeads = [];
let visitorJourneys = [];
let selectedLeadIds = new Set();
let leadDialogMode = 'edit';
let operations = null;
let workspace = null;
let avisos = null;
let googleAds = null;

const blankItems = {
  units: () => ({ id: crypto.randomUUID(), name: 'Nova unidade', cep: '', street: '', number: '', complement: '', neighborhood: '', city: '', state: '', address: '', phone: '', contactUrl: '', contactButtonLabel: '', whatsappMessage: '', collectLead: true, mapsUrl: '', mapsQuery: '', website: '', active: true }),
  links: () => ({ id: crypto.randomUUID(), title: 'Novo link', url: '', preMessage: '', collectLead: true, active: true }),
  formations: () => ({ id: crypto.randomUUID(), category: 'course', title: 'Nova formação', eyebrow: 'Para dentistas e estudantes', description: '', format: 'Presencial', schedule: '', location: '', whatsappPhone: '', buttonLabel: 'Quero informações', whatsappMessage: '', active: true }),
  campaigns: () => ({ id: crypto.randomUUID(), title: 'Nova campanha', description: '', url: '', buttonLabel: 'Saiba mais', active: true }),
  testimonials: () => ({ id: crypto.randomUUID(), author: 'Paciente', treatment: '', text: '', active: true }),
  portfolio: () => ({ id: crypto.randomUUID(), title: 'Novo resultado', procedure: '', description: '', details: '', mediaUrl: '', fileName: '', posterUrl: '', mediaType: 'image', active: true }),
};

const PORTFOLIO_ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
  'video/mp4',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'text/plain',
  'text/csv',
].join(',');

const DOCUMENT_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'csv']);

function detectMediaType(file) {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (DOCUMENT_EXTENSIONS.has(extension)) return 'document';
  return '';
}

async function canDecodeImage(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve;
      image.onerror = () => reject(new Error('A imagem não pôde ser decodificada'));
      image.src = objectUrl;
    });
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function mediaPreview(item) {
  const url = escapeHtml(item.mediaUrl || '');
  if (item.mediaType === 'document') {
    return `<a class="document-preview" href="${url || '#'}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">DOC</span><strong>${escapeHtml(item.fileName || 'Abrir documento')}</strong><small>Visualizar arquivo</small></a>`;
  }
  const fallback = '/assets/video-poster.webp';
  const tag = item.mediaType === 'video' ? 'video' : 'img';
  const attributes = item.mediaType === 'video' ? 'muted controls playsinline' : 'alt="Prévia da mídia"';
  return `<${tag} class="media-thumb" src="${url || fallback}" ${attributes}></${tag}>`;
}

function isCloseFriendsFormation(item = {}) {
  return item.category === 'close_friends' || /close\s*friends/i.test(item.title || '');
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

function setStatus(message, state = '') {
  saveStatus.textContent = message;
  saveStatus.dataset.state = state;
}

function setDirty(value = true) {
  dirty = value;
  setStatus(value ? 'Alterações não salvas' : 'Tudo salvo', value ? 'dirty' : 'saved');
  if (value) sendPreview();
}

function showLogin() {
  loginScreen.hidden = false;
  passwordSetupScreen.hidden = true;
  adminApp.hidden = true;
}

function showAdmin() {
  loginScreen.hidden = true;
  passwordSetupScreen.hidden = true;
  adminApp.hidden = false;
}

function showPasswordSetup() {
  loginScreen.hidden = true;
  passwordSetupScreen.hidden = false;
  adminApp.hidden = true;
  document.querySelector('#new-password').focus();
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector('button');
  button.disabled = true;
  loginFeedback.textContent = 'Validando acesso…';
  const { data, error } = await supabase.auth.signInWithPassword({
    email: loginForm.querySelector('#email').value.trim(),
    password: loginForm.querySelector('#password').value,
  });
  if (error) {
    loginFeedback.textContent = 'E-mail ou senha incorretos.';
  } else {
    loginFeedback.textContent = 'Acesso confirmado. Abrindo o painel…';
    await openAdmin(data.session);
  }
  button.disabled = false;
});

firstAccessButton.addEventListener('click', async () => {
  firstAccessButton.disabled = true;
  loginFeedback.textContent = 'Enviando validação por e-mail…';
  const { error } = await supabase.auth.signInWithOtp({
    email: loginForm.querySelector('#email').value.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: ADMIN_REDIRECT_URL },
  });
  loginFeedback.textContent = error
    ? `Não foi possível enviar: ${error.message}`
    : 'E-mail enviado. Abra o link para cadastrar sua senha.';
  firstAccessButton.disabled = false;
});

passwordSetupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = passwordSetupForm['new-password'].value;
  const confirmation = passwordSetupForm['confirm-password'].value;
  const button = passwordSetupForm.querySelector('button');

  if (password.length < 8) {
    passwordSetupFeedback.textContent = 'A senha precisa ter pelo menos 8 caracteres.';
    return;
  }
  if (password !== confirmation) {
    passwordSetupFeedback.textContent = 'As senhas digitadas não são iguais.';
    return;
  }

  button.disabled = true;
  passwordSetupFeedback.textContent = 'Cadastrando sua senha…';
  const currentMetadata = session?.user?.user_metadata || {};
  const { data, error } = await supabase.auth.updateUser({
    password,
    data: { ...currentMetadata, card_password_configured: true },
  });

  if (error) {
    passwordSetupFeedback.textContent = `Não foi possível cadastrar: ${error.message}`;
    button.disabled = false;
    return;
  }

  session = { ...session, user: data.user };
  passwordSetupForm.reset();
  passwordSetupFeedback.textContent = 'Senha cadastrada com sucesso.';
  button.disabled = false;
  await openAdmin(session, true);
});

document.querySelector('#logout').addEventListener('click', async () => {
  await supabase.auth.signOut();
  session = null;
  showLogin();
});

const sectionDetails = {
  ...Object.fromEntries(Object.entries(workspaceSections).map(([key,[title,context]])=>[key,{title,context}])),
  'visao-geral': { title: 'Visão geral', context: 'Desempenho do cartão' },
  acessos: { title: 'Instagram e acessos', context: 'Jornada dos visitantes' },
  empresa: { title: 'Dados da empresa', context: 'Configuração do cartão' },
  unidades: { title: 'Unidades', context: 'Configuração do atendimento' },
  links: { title: 'WhatsApp e contatos', context: 'Configuração do atendimento' },
  formacoes: { title: 'Formações e cursos', context: 'Conteúdo do cartão' },
  contatos: { title: 'CRM de contatos', context: 'Site e cartão · atendimento' },
  pipeline: { title: 'Pipeline', context: 'Etapas de atendimento' },
  avaliacoes: { title: 'Avaliações', context: 'Agendamentos de leads' },
  pacientes: { title: 'Pacientes interessados', context: 'Contatos de pacientes' },
  agenda: { title: 'Agenda', context: 'Avaliações' },
  'campanhas-crm': { title: 'Campanhas', context: 'Links de captação' },
  origens: { title: 'Origens', context: 'Aquisição de leads' },
  relatorios: { title: 'Relatórios', context: 'Resultados de captação' },
  avisos: { title: 'Avisos', context: 'Aviso de lead novo' },
  equipe: { title: 'Equipe e acesso', context: 'Permissões' },
  site: { title: 'Editar site', context: 'Conteúdo e identidade' },
  casos: { title: 'Antes e depois', context: 'Resultados do site' },
  campanhas: { title: 'Campanhas e promoções', context: 'Conteúdo do cartão' },
  depoimentos: { title: 'Depoimentos', context: 'Conteúdo do cartão' },
};

function activatePanel(section, shouldScroll = false) {
  const button = document.querySelector(`.nav-link[data-section="${section}"]`);
  const panel = document.querySelector(`[data-panel="${section}"]`);
  // Link antigo para uma área que saiu do painel: abre a visão geral.
  if ((!button || !panel) && section !== 'visao-geral') return activatePanel('visao-geral', shouldScroll);
  if (!button || !panel) return;
  // Área fora das permissões da pessoa: abre a primeira que ela pode ver.
  if (!podeVer(section)) {
    const permitida = primeiraSecaoPermitida();
    if (permitida && permitida !== section) return activatePanel(permitida, shouldScroll);
    if (!permitida) return;
  }
  document.querySelectorAll('.nav-link, .panel').forEach((element) => element.classList.remove('is-active'));
  button.classList.add('is-active');
  panel.classList.add('is-active');
  adminApp.dataset.activeSection = section;
  if (window.location.search !== `?section=${encodeURIComponent(section)}`) {
    window.history.replaceState(null, '', `?section=${encodeURIComponent(section)}`);
  }
  // Editores embutidos (/config) só carregam quando a área é aberta.
  const frame = panel.querySelector('iframe.site-editor-frame[data-src]');
  if (frame && !frame.src) frame.src = frame.dataset.src;
  saveButton.hidden = nivelDaSecao(section) !== 'editar' || Boolean(workspaceSections[section]) || ['site', 'casos', 'contatos', 'pipeline', 'avaliacoes', 'pacientes', 'agenda', 'campanhas-crm', 'origens', 'relatorios', 'avisos', 'equipe', 'acessos', 'visao-geral'].includes(section);
  saveStatus.hidden = saveButton.hidden;
  document.querySelector('.preview-pane').hidden = saveButton.hidden;
  operations?.activate(section);
  avisos?.activate(section);
  googleAds?.activate(section);
  void workspace?.activate(section);
  if (section === 'links' && content) renderUnitContacts();
  const details = sectionDetails[section];
  const title = document.querySelector('#workspace-title');
  const context = document.querySelector('#workspace-context');
  const mobileNav = document.querySelector('#mobile-section-nav');
  if (title && details) title.textContent = details.title;
  if (context && details) context.textContent = details.context;
  if (mobileNav) mobileNav.value = section;
  if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('.nav-link').forEach((button) => {
  button.addEventListener('click', () => activatePanel(button.dataset.section));
});

document.querySelector('#mobile-section-nav')?.addEventListener('change', (event) => {
  activatePanel(event.target.value, true);
});

document.querySelectorAll('[data-jump-panel]').forEach((button) => {
  button.addEventListener('click', () => activatePanel(button.dataset.jumpPanel, true));
});

function fillCompany() {
  contentForm.querySelectorAll('[name^="company."]').forEach((field) => {
    const key = field.name.split('.')[1];
    field.value = content.company?.[key] ?? (key === 'logoVariant' ? 'primaryDark' : key === 'whatsappMode' ? 'shared' : '');
  });
  const previews = {
    'hero-preview': content.company?.heroImage || DEFAULT_IDENTITY_ASSETS.heroImage,
    'logo-primary-dark-preview': content.company?.logoPrimaryDark || DEFAULT_IDENTITY_ASSETS.logoPrimaryDark,
    'logo-primary-light-preview': content.company?.logoPrimaryLight || DEFAULT_IDENTITY_ASSETS.logoPrimaryLight,
    'logo-horizontal-preview': content.company?.logoHorizontal || DEFAULT_IDENTITY_ASSETS.logoHorizontal,
  };
  Object.entries(previews).forEach(([id, source]) => {
    const image = document.getElementById(id);
    if (image) image.src = source;
  });
}

function fillFormationSettings() {
  contentForm.querySelectorAll('[name^="formationSettings."]').forEach((field) => {
    const key = field.name.split('.')[1];
    field.value = content.formationSettings?.[key] ?? '';
  });
}

function field(label, key, value, options = {}) {
  const { wide = false, type = 'text', placeholder = '' } = options;
  return `<label class="field${wide ? ' wide' : ''}">${label}<input data-key="${key}" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" /></label>`;
}

function textareaField(label, key, value, options = {}) {
  const { wide = false, placeholder = '', rows = 3 } = options;
  return `<label class="field${wide ? ' wide' : ''}">${label}<textarea data-key="${key}" rows="${rows}" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value)}</textarea></label>`;
}

function toggle(value, label = 'Mostrar no cartão') {
  return `<label class="toggle"><input data-key="active" type="checkbox" ${value ? 'checked' : ''} /> ${label}</label>`;
}

function leadToggle(value) {
  return `<label class="toggle toggle--lead"><input data-key="collectLead" type="checkbox" ${value !== false ? 'checked' : ''} /> Pedir nome e telefone antes de abrir</label>`;
}

function renderUnitContacts() {
  const list = document.querySelector('#unit-contacts-list');
  const units = content.units || [];
  if (!units.length) {
    list.innerHTML = '<div class="empty-state"><strong>Nenhuma unidade cadastrada</strong><p>Cadastre uma unidade primeiro.</p></div>';
    return;
  }
  list.innerHTML = units.map((unit, index) => `
    <article class="repeat-card unit-contact-card" data-type="units" data-index="${index}">
      <div class="repeat-card__top">
        <div><small>Unidade</small><strong>${escapeHtml(unit.name || unit.city || `Unidade ${index + 1}`)}</strong></div>
        <span class="unit-contact-card__badge">Direcionamento separado</span>
      </div>
      <div class="fields">
        ${field('Texto do botão', 'contactButtonLabel', unit.contactButtonLabel || '', { placeholder: `Agendar em ${unit.city || unit.name || 'esta unidade'}` })}
        ${field('WhatsApp desta unidade', 'phone', unit.phone || '', { placeholder: '5516999999999' })}
        ${field('Destino do botão (opcional)', 'contactUrl', unit.contactUrl || '', { wide: true, type: 'url', placeholder: 'Deixe vazio para abrir o WhatsApp acima' })}
        ${field('Mensagem pré-preenchida desta unidade', 'whatsappMessage', unit.whatsappMessage || '', { wide: true, placeholder: 'Olá! Meu nome é {nome} e quero atendimento nesta unidade.' })}
        <div class="field wide">${leadToggle(unit.collectLead)}</div>
      </div>
    </article>
  `).join('');
}

function renderList(type) {
  const list = document.querySelector(`#${type}-list`);
  if (!list) return; // área removida do painel (ex.: portfolio, substituído por Antes e depois)
  const items = content[type] || [];
  if (!items.length) {
    list.replaceChildren(document.querySelector('#empty-template').content.cloneNode(true));
    return;
  }

  list.innerHTML = items.map((item, index) => {
    const title = item.name || item.title || item.author || `Item ${index + 1}`;
    let fields = '';
    if (type === 'units') fields = [
      field('Nome da unidade', 'name', item.name),
      `<label class="field">CEP<input data-key="cep" value="${escapeHtml(item.cep || '')}" inputmode="numeric" maxlength="9" placeholder="00000-000" /><small class="cep-status" aria-live="polite"></small></label>`,
      field('Rua', 'street', item.street || ''), field('Número', 'number', item.number || ''),
      field('Complemento', 'complement', item.complement || ''), field('Bairro', 'neighborhood', item.neighborhood || ''),
      field('Cidade', 'city', item.city), field('Estado', 'state', item.state || '', { placeholder: 'SP' }),
      field('Endereço exibido no cartão', 'address', item.address, { wide: true }), field('WhatsApp', 'phone', item.phone),
      field('Mensagem pré-preenchida do WhatsApp', 'whatsappMessage', item.whatsappMessage || '', { wide: true, placeholder: 'Olá! Meu nome é {nome}…' }),
      field('Busca do mapa', 'mapsQuery', item.mapsQuery), field('Link do Google', 'mapsUrl', item.mapsUrl, { type: 'url' }),
      field('Link de avaliação no Google', 'reviewUrl', item.reviewUrl || '', { type: 'url', wide: true, placeholder: 'https://g.page/r/…/review' }),
      field('Site da unidade', 'website', item.website, { type: 'url' }),
      `<div class="field wide">${leadToggle(item.collectLead)}</div>`,
    ].join('');
    if (type === 'links') fields = field('Texto do botão', 'title', item.title) + field('Link', 'url', item.url, { type: 'url' }) + field('Mensagem pré-preenchida (para link do WhatsApp)', 'preMessage', item.preMessage || '', { wide: true, placeholder: 'Olá! Meu nome é {nome}…' }) + `<div class="field wide">${leadToggle(item.collectLead)}</div>`;
    if (type === 'formations') fields = [
      field('Nome da formação', 'title', item.title),
      field('Selo acima do título', 'eyebrow', item.eyebrow || '', { placeholder: 'Curso presencial' }),
      textareaField('Descrição', 'description', item.description || '', { wide: true, placeholder: 'Apresente os objetivos e diferenciais desta formação.' }),
      field('Formato', 'format', item.format || '', { placeholder: 'Presencial, online ou imersão' }),
      field('Data ou disponibilidade', 'schedule', item.schedule || '', { placeholder: 'Próxima turma em breve' }),
      field('Cidade ou local', 'location', item.location || '', { placeholder: 'Franca - SP' }),
      field('WhatsApp específico', 'whatsappPhone', item.whatsappPhone || '', { placeholder: 'Deixe vazio para usar o padrão' }),
      field('Texto do botão', 'buttonLabel', item.buttonLabel || '', { placeholder: 'Quero saber mais' }),
      textareaField('Mensagem enviada ao WhatsApp', 'whatsappMessage', item.whatsappMessage || '', { wide: true, rows: 4, placeholder: 'Olá! Meu nome é {nome}. Quero informações sobre {curso}. Sou {perfil}. {curso_anterior}' }),
    ].join('');
    if (type === 'campaigns') fields = field('Título', 'title', item.title) + field('Texto', 'description', item.description, { wide: true }) + field('Texto do botão', 'buttonLabel', item.buttonLabel) + field('Link', 'url', item.url, { type: 'url' });
    if (type === 'testimonials') fields = field('Nome', 'author', item.author) + field('Tratamento (opcional)', 'treatment', item.treatment || '') + field('Depoimento', 'text', item.text, { wide: true });
    if (type === 'portfolio') fields = field('Título do resultado', 'title', item.title) + field('Procedimento ou trabalho', 'procedure', item.procedure || '') + field('Descrição do resultado', 'description', item.description || '', { wide: true, placeholder: 'Conte o que foi realizado e o objetivo do caso.' }) + field('Informações complementares', 'details', item.details || '', { wide: true, placeholder: 'Ex.: planejamento individualizado, período ou técnica.' }) + field('URL da mídia ou documento', 'mediaUrl', item.mediaUrl, { wide: true, type: 'url' }) + `<label class="field">Tipo<select data-key="mediaType"><option value="image" ${item.mediaType === 'image' || !item.mediaType ? 'selected' : ''}>Imagem</option><option value="video" ${item.mediaType === 'video' ? 'selected' : ''}>Vídeo</option><option value="document" ${item.mediaType === 'document' ? 'selected' : ''}>Documento</option></select></label>` + field('Capa do vídeo', 'posterUrl', item.posterUrl || '', { type: 'url' });

    const media = type === 'portfolio'
      ? `<div class="media-preview">${mediaPreview(item)}<span>${item.mediaType === 'document' ? 'Documento anexado' : 'Prévia da mídia'}</span><label class="upload">Anexar ou trocar arquivo<input type="file" data-upload accept="${PORTFOLIO_ACCEPT}" /></label></div>`
      : '';

    return `<article class="repeat-card" data-type="${type}" data-index="${index}">${media}<div><div class="repeat-card__top"><strong>${escapeHtml(title)}</strong><button class="remove" type="button" data-remove>Remover</button></div><div class="fields">${fields}<div class="field wide">${toggle(item.active !== false, type === 'testimonials' ? 'Mostrar no site e no cartão' : 'Mostrar no cartão')}</div></div></div></article>`;
  }).join('');
}

function renderAll() {
  fillCompany();
  fillFormationSettings();
  ['units', 'links', 'formations', 'campaigns', 'testimonials', 'portfolio'].forEach(renderList);
  renderUnitContacts();
  sendPreview();
}

document.querySelectorAll('[data-add]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.add;
    content[type] ||= [];
    content[type].push(blankItems[type]());
    renderList(type);
    setDirty();
  });
});

contentForm.addEventListener('input', (event) => {
  const companyName = event.target.name;
  if (companyName?.startsWith('company.')) {
    const key = companyName.split('.')[1];
    content.company[key] = event.target.value;
    const previewId = IDENTITY_PREVIEW_IDS[key];
    if (previewId) document.getElementById(previewId).src = event.target.value || DEFAULT_IDENTITY_ASSETS[key];
    setDirty();
    return;
  }
  if (companyName?.startsWith('formationSettings.')) {
    const key = companyName.split('.')[1];
    content.formationSettings ||= {};
    content.formationSettings[key] = event.target.value;
    setDirty();
    return;
  }
  const card = event.target.closest('.repeat-card');
  if (!card) return;
  if (!event.target.dataset.key) return;
  const item = content[card.dataset.type][Number(card.dataset.index)];
  item[event.target.dataset.key] = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
  if (card.dataset.type === 'units' && ['street', 'number', 'complement', 'neighborhood', 'city', 'state'].includes(event.target.dataset.key)) syncUnitAddress(item, card);
  const heading = card.querySelector('.repeat-card__top strong');
  heading.textContent = item.name || item.title || item.author || 'Item';
  setDirty();
});

function syncUnitAddress(item, card) {
  const locality = [item.city, item.state].filter(Boolean).join(' - ');
  item.address = [item.street, item.number, item.complement, item.neighborhood, locality].filter(Boolean).join(', ');
  const addressField = card?.querySelector('[data-key="address"]');
  if (addressField) addressField.value = item.address;
}

contentForm.addEventListener('focusout', async (event) => {
  if (event.target.dataset.key !== 'cep') return;
  const card = event.target.closest('.repeat-card');
  const item = content.units[Number(card.dataset.index)];
  const status = event.target.parentElement.querySelector('.cep-status');
  const digits = event.target.value.replace(/\D/g, '');
  if (digits.length !== 8) {
    status.textContent = digits ? 'Digite os 8 números do CEP.' : '';
    status.dataset.state = 'error';
    return;
  }
  event.target.value = `${digits.slice(0, 5)}-${digits.slice(5)}`;
  item.cep = event.target.value;
  status.textContent = 'Pesquisando endereço…';
  status.dataset.state = '';
  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    const data = await response.json();
    if (!response.ok || data.erro) throw new Error('CEP não encontrado');
    Object.assign(item, { street: data.logradouro || '', neighborhood: data.bairro || '', city: data.localidade || '', state: data.uf || '' });
    syncUnitAddress(item);
    renderList('units');
    const refreshed = document.querySelector(`#units-list .repeat-card[data-index="${card.dataset.index}"]`);
    const refreshedStatus = refreshed?.querySelector('.cep-status');
    if (refreshedStatus) { refreshedStatus.textContent = 'Endereço encontrado. Complete o número.'; refreshedStatus.dataset.state = 'success'; }
    setDirty();
  } catch {
    status.textContent = 'CEP não encontrado. Confira e tente novamente.';
    status.dataset.state = 'error';
  }
});

contentForm.addEventListener('click', (event) => {
  const removeButton = event.target.closest('[data-remove]');
  if (!removeButton) return;
  const card = removeButton.closest('.repeat-card');
  content[card.dataset.type].splice(Number(card.dataset.index), 1);
  renderList(card.dataset.type);
  setDirty();
});

contentForm.addEventListener('change', async (event) => {
  if (event.target.matches('[data-identity-upload]') && event.target.files?.[0]) {
    const file = event.target.files[0];
    const key = event.target.dataset.identityUpload;
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      setStatus(file.size > 20 * 1024 * 1024 ? 'A imagem ultrapassa o limite de 20 MB.' : 'Selecione um arquivo de imagem compatível.', 'error');
      event.target.value = '';
      return;
    }
    setStatus('Validando a imagem…');
    if (!await canDecodeImage(file)) {
      setStatus('Esta imagem parece estar danificada ou não é compatível com o navegador.', 'error');
      event.target.value = '';
      return;
    }
    const extension = file.name.split('.').pop().toLowerCase();
    const path = `identity-${key}-${Date.now()}-${crypto.randomUUID()}.${extension}`;
    event.target.disabled = true;
    setStatus('Enviando imagem da identidade…');
    const { error } = await supabase.storage.from('digital-card-media').upload(path, file, { cacheControl: '31536000', upsert: false });
    event.target.disabled = false;
    if (error) {
      setStatus(`Falha no envio: ${error.message}`, 'error');
      return;
    }
    const { data } = supabase.storage.from('digital-card-media').getPublicUrl(path);
    content.company[key] = data.publicUrl;
    const input = contentForm.querySelector(`[name="company.${key}"]`);
    if (input) input.value = data.publicUrl;
    const image = document.getElementById(event.target.dataset.preview);
    if (image) image.src = data.publicUrl;
    setDirty();
    return;
  }
  if (!event.target.matches('[data-upload]') || !event.target.files?.[0]) return;
  const file = event.target.files[0];
  const card = event.target.closest('.repeat-card');
  const item = content.portfolio[Number(card.dataset.index)];
  const mediaType = detectMediaType(file);
  if (!mediaType) {
    setStatus('Formato não aceito. Selecione uma imagem, MP4 ou documento compatível.', 'error');
    event.target.value = '';
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    setStatus('O arquivo ultrapassa o limite de 20 MB.', 'error');
    event.target.value = '';
    return;
  }
  const extension = file.name.split('.').pop().toLowerCase();
  const path = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  event.target.disabled = true;
  setStatus('Enviando mídia…');
  const { error } = await supabase.storage.from('digital-card-media').upload(path, file, { cacheControl: '31536000', upsert: false });
  event.target.disabled = false;
  if (error) {
    setStatus(`Falha no envio: ${error.message}`, 'error');
    return;
  }
  const { data } = supabase.storage.from('digital-card-media').getPublicUrl(path);
  item.mediaUrl = data.publicUrl;
  item.mediaType = mediaType;
  item.fileName = file.name;
  renderList('portfolio');
  setDirty();
});

function sendPreview() {
  if (!content || !preview.contentWindow) return;
  preview.contentWindow.postMessage({ type: 'vert-card-preview', content }, window.location.origin);
}

async function loadMetrics() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [clickResult, leadResult] = await Promise.all([
    supabase.from('digital_card_clicks').select('botao,visitor_id,instagram_handle,created_at,origem,dispositivo,unidade').eq('superficie', 'digital_card').in('evento', ['page_view', 'cta_click', 'consent', 'lead_created']).gte('created_at', since),
    supabase.from('digital_card_leads').select('visitor_id,instagram_handle,age_range,gender,created_at').gte('created_at', since),
  ]);
  if (clickResult.error || leadResult.error) return;
  const data = clickResult.data || [];
  const leads = leadResult.data || [];
  const views = data.filter((row) => row.botao === 'visualizacao_pagina').length;
  const interactions = data.filter((row) => !['visualizacao_pagina', 'consentimento_autorizado', 'preferencias_privacidade'].includes(row.botao));
  const clicks = interactions.length;
  const visitors = new Set(data.map((row) => row.visitor_id).filter(Boolean)).size;
  document.querySelector('#metric-views').textContent = views.toLocaleString('pt-BR');
  document.querySelector('#metric-clicks').textContent = clicks.toLocaleString('pt-BR');
  document.querySelector('#metric-visitors').textContent = visitors.toLocaleString('pt-BR');
  document.querySelector('#metric-leads').textContent = leads.length.toLocaleString('pt-BR');
  renderOverviewInsights(data, leads, interactions);
}

const BUTTON_LABELS = {
  whatsapp: 'WhatsApp', whatsapp_fixo: 'WhatsApp fixo', whatsapp_agendar: 'WhatsApp · agendar',
  instagram_clinica: 'Instagram da clínica', instagram_anita: 'Instagram da Dra. Anita',
  localizacoes: 'Localizações', salvar_contato: 'Salvar contato', curso_presencial: 'Curso presencial',
};

function readableButton(button = '') {
  return BUTTON_LABELS[button] || String(button).replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
}

function renderRanking(id, entries, emptyMessage = 'Sem dados no período') {
  const target = document.querySelector(`#${id}`);
  if (!target) return;
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const max = Math.max(1, ...entries.map(([, count]) => count));
  target.innerHTML = entries.length ? entries.map(([label, count]) => `<div class="ranking-row"><div><span>${escapeHtml(label)}</span><strong>${count.toLocaleString('pt-BR')}</strong></div><i style="--value:${Math.round((count / max) * 100)}%"></i><small>${total ? Math.round((count / total) * 100) : 0}%</small></div>`).join('') : `<p class="overview-empty">${escapeHtml(emptyMessage)}</p>`;
}

function countBy(rows, key, fallback = 'Não informado') {
  const counts = new Map();
  rows.forEach((row) => { const value = row[key] || fallback; counts.set(value, (counts.get(value) || 0) + 1); });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function renderOverviewInsights(clicks, leads, interactions) {
  const journeys = aggregateVisitorJourneys(clicks, leads);
  const viewed = journeys.filter((journey) => journey.stage === 'viewed').length;
  const clicked = journeys.filter((journey) => journey.clicks > 0 && !journey.lead).length;
  const contacted = journeys.filter((journey) => journey.lead).length;
  document.querySelector('#overview-viewed').textContent = viewed.toLocaleString('pt-BR');
  document.querySelector('#overview-clicked').textContent = clicked.toLocaleString('pt-BR');
  document.querySelector('#overview-contacted').textContent = contacted.toLocaleString('pt-BR');

  const buttons = new Map();
  interactions.forEach((row) => buttons.set(readableButton(row.botao), (buttons.get(readableButton(row.botao)) || 0) + 1));
  renderRanking('overview-buttons', [...buttons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5));

  const periods = new Map([['Manhã · 06h–11h', 0], ['Tarde · 12h–17h', 0], ['Noite · 18h–23h', 0], ['Madrugada · 00h–05h', 0]]);
  clicks.filter((row) => row.botao === 'visualizacao_pagina').forEach((row) => {
    const hourText = new Intl.DateTimeFormat('pt-BR', { hour:'2-digit', hour12:false, timeZone:'America/Sao_Paulo' }).format(new Date(row.created_at));
    const hour = Number(hourText.replace(/\D/g, '')) % 24;
    const label = hour < 6 ? 'Madrugada · 00h–05h' : hour < 12 ? 'Manhã · 06h–11h' : hour < 18 ? 'Tarde · 12h–17h' : 'Noite · 18h–23h';
    periods.set(label, periods.get(label) + 1);
  });
  renderRanking('overview-hours', [...periods.entries()].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]));

  const ageLabels = { '18-24':'18 a 24', '25-34':'25 a 34', '35-44':'35 a 44', '45-54':'45 a 54', '55-64':'55 a 64', '65+':'65 ou mais', 'Não informado':'Não informado' };
  renderRanking('overview-age', countBy(leads, 'age_range').map(([value, count]) => [ageLabels[value] || value, count]), 'Ainda não há contatos no período');
  const genderLabels = { feminino:'Feminino', masculino:'Masculino', outro:'Outro', prefiro_nao_informar:'Prefere não informar', 'Não informado':'Não informado' };
  renderRanking('overview-gender', countBy(leads, 'gender').map(([value, count]) => [genderLabels[value] || value, count]), 'Ainda não há contatos no período');
}

async function loadLeads({ silent = false } = {}) {
  const list = document.querySelector('#leads-list');
  const formationList = document.querySelector('#formation-leads-list');
  const journeyList = document.querySelector('#journey-list');
  if (!silent) {
    list.innerHTML = '<div class="empty-state"><strong>Carregando contatos…</strong></div>';
    if (journeyList) journeyList.innerHTML = '<div class="empty-state"><strong>Carregando acessos…</strong></div>';
    if (formationList) formationList.innerHTML = '<div class="empty-state"><strong>Carregando interessados…</strong></div>';
  }
  const [leadResult, clickResult] = await Promise.all([
    loadAllSiteLeads(),
    supabase.from('digital_card_clicks').select('visitor_id,botao,unidade,origem,dispositivo,instagram_handle,created_at').eq('superficie', 'digital_card').in('evento', ['page_view', 'cta_click', 'consent', 'lead_created']).not('visitor_id', 'is', null).order('created_at', { ascending: false }).limit(5000),
  ]);
  if (leadResult.error) {
    const message = leadResult.error.message;
    list.innerHTML = `<div class="empty-state"><strong>Não foi possível carregar</strong><p>${escapeHtml(message)}</p></div>`;
    if (journeyList) journeyList.innerHTML = list.innerHTML;
    if (formationList) formationList.innerHTML = list.innerHTML;
    operations?.setError(message);
    return;
  }
  const data = leadResult.data || [];
  contactLeads = data;
  const ownerFilter=document.querySelector('#vert-contact-owner');if(ownerFilter){const current=ownerFilter.value;ownerFilter.innerHTML='<option value="">Todos os responsáveis</option><option value="__unassigned">Não atribuídos</option>'+[...new Set(data.map(l=>l.assigned_to).filter(Boolean))].sort().map(n=>'<option value="'+escapeHtml(n)+'">'+escapeHtml(n)+'</option>').join('');ownerFilter.value=current;}
  formationLeads = data.filter((lead) => lead.lead_type === 'formation');
  visitorJourneys = aggregateVisitorJourneys(clickResult.data || [], data);
  selectedLeadIds = new Set([...selectedLeadIds].filter((id) => contactLeads.some((lead) => lead.id === id)));
  renderVisitorJourneys();
  renderContactList();
  renderCrmSummary();
  operations?.setLeads(data);
  workspace?.onLeadsChanged();
  if (formationList) formationList.innerHTML = formationLeads.length
    ? formationLeads.map(renderFormationLeadCard).join('')
    : '<div class="empty-state"><strong>Nenhum interessado ainda</strong><p>Os leads dos cursos aparecerão aqui com suas respostas.</p></div>';
}

async function loadAllSiteLeads() {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const result = await supabase.from('digital_card_leads')
      .select('id,name,phone,profession,button,unit,destination,created_at,lead_type,is_dentist,has_previous_course,course_title,marked,tags,updated_at,visitor_id,instagram_handle,source_origin,age_range,gender,answers,pipeline_status,internal_notes,next_followup_at,appointment_at,assigned_to,' + COLUNAS_CAMPANHA)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + pageSize - 1);
    if (result.error) return { data: null, error: result.error };
    rows.push(...(result.data || []));
    if ((result.data || []).length < pageSize) return { data: rows, error: null };
  }
}

function aggregateVisitorJourneys(clicks, leads) {
  const leadByVisitor = new Map();
  leads.forEach((lead) => {
    if (lead.visitor_id && !leadByVisitor.has(lead.visitor_id)) leadByVisitor.set(lead.visitor_id, lead);
  });
  const grouped = new Map();
  clicks.forEach((click) => {
    const id = click.visitor_id;
    if (!id) return;
    const current = grouped.get(id) || { visitorId:id, views:0, clicks:0, buttons:new Set(), origin:click.origem || 'direto', device:click.dispositivo || '', instagram:click.instagram_handle || '', firstAt:click.created_at, lastAt:click.created_at };
    if (click.botao === 'visualizacao_pagina') current.views += 1;
    else if (!['consentimento_autorizado', 'preferencias_privacidade'].includes(click.botao)) { current.clicks += 1; current.buttons.add(click.botao); }
    if (new Date(click.created_at) < new Date(current.firstAt)) current.firstAt = click.created_at;
    if (new Date(click.created_at) > new Date(current.lastAt)) {
      current.lastAt = click.created_at;
      current.origin = click.origem || current.origin;
      current.device = click.dispositivo || current.device;
      current.instagram = click.instagram_handle || current.instagram;
    } else if (!current.instagram && click.instagram_handle) {
      current.instagram = click.instagram_handle;
    }
    grouped.set(id, current);
  });
  return [...grouped.values()].map((journey) => {
    const lead = leadByVisitor.get(journey.visitorId) || null;
    const instagram = lead?.instagram_handle || journey.instagram || '';
    const stage = lead ? 'identified' : journey.clicks > 0 ? 'clicked' : 'viewed';
    return { ...journey, buttons:[...journey.buttons], lead, instagram, stage };
  }).sort((a, b) => new Date(b.lastAt) - new Date(a.lastAt));
}

function filteredVisitorJourneys() {
  const search = document.querySelector('#journey-search').value.trim().toLocaleLowerCase('pt-BR');
  const filter = document.querySelector('#journey-filter').value;
  return visitorJourneys.filter((journey) => {
    const searchable = [journey.lead?.name, journey.lead?.phone, journey.instagram, journey.origin, journey.device, ...journey.buttons, ...journey.buttons.map(readableButton)].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
    const matchesStage = filter === 'all' || (filter === 'instagram' ? Boolean(journey.instagram) : journey.stage === filter);
    return matchesStage && (!search || searchable.includes(search));
  });
}

function renderVisitorJourneys() {
  const list = document.querySelector('#journey-list');
  if (!list) return;
  const journeys = filteredVisitorJourneys();
  const journeySummary = {
    total: visitorJourneys.length,
    viewed: visitorJourneys.filter((journey) => journey.stage === 'viewed').length,
    clicked: visitorJourneys.filter((journey) => journey.clicks > 0).length,
    identified: visitorJourneys.filter((journey) => journey.lead).length,
  };
  Object.entries(journeySummary).forEach(([key, value]) => {
    const metric = document.querySelector(`#journey-summary-${key}`);
    if (metric) metric.textContent = value.toLocaleString('pt-BR');
  });
  const journeyCount = document.querySelector('#journey-count');
  journeyCount.textContent = `${journeys.length} ${journeys.length === 1 ? 'pessoa' : 'pessoas'}`;
  if (!journeys.length) {
    list.innerHTML = '<div class="empty-state"><strong>Nenhum acesso encontrado</strong><p>Ajuste a busca ou a etapa selecionada.</p></div>';
    return;
  }
  list.innerHTML = journeys.map(renderVisitorJourney).join('');
}

function renderVisitorJourney(journey) {
  const lead = journey.lead;
  const name = lead?.name || journey.instagram || `Visitante ${journey.visitorId.slice(0, 6).toUpperCase()}`;
  const stageLabels = { viewed:'Só visualizou', clicked:'Clicou', identified:'Enviou contato' };
  const stageClass = journey.stage === 'identified' ? ' journey-status--identified' : journey.stage === 'clicked' ? ' journey-status--clicked' : '';
  const instagramUser = String(journey.instagram || '').replace(/^@/, '');
  const instagramLink = instagramUser ? `<a href="https://www.instagram.com/${encodeURIComponent(instagramUser)}" target="_blank" rel="noopener noreferrer">${escapeHtml(journey.instagram)}</a>` : '';
  const phoneDigits = String(lead?.phone || '').replace(/\D/g, '');
  const phoneLink = phoneDigits ? `<a href="https://wa.me/${phoneDigits}" target="_blank" rel="noopener noreferrer">${escapeHtml(lead.phone)}</a>` : '';
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle:'short', timeStyle:'short' }).format(new Date(journey.lastAt));
  const interactions = journey.buttons.map(readableButton);
  const lastButton = interactions[0] || '—';
  return `<article class="journey-row" role="row">
    <div class="journey-row__identity" role="cell" data-label="Pessoa"><strong>${escapeHtml(name)}</strong>${instagramLink}${phoneLink}</div>
    <div role="cell" data-label="Etapa"><span class="journey-status${stageClass}">${stageLabels[journey.stage]}</span></div>
    <div class="journey-number" role="cell" data-label="Acessos"><strong>${journey.views}</strong></div>
    <div class="journey-number" role="cell" data-label="Cliques"><strong>${journey.clicks}</strong></div>
    <div class="journey-button" role="cell" data-label="Último botão"><strong>${escapeHtml(lastButton)}</strong>${interactions.length > 1 ? `<small>+ ${interactions.length - 1} outro(s)</small>` : ''}</div>
    <div class="journey-origin" role="cell" data-label="Origem"><span>${escapeHtml(journey.origin)}</span><small>${escapeHtml(journey.device || 'não informado')}</small></div>
    <time role="cell" data-label="Último acesso" datetime="${escapeHtml(journey.lastAt)}">${escapeHtml(date)}</time>
  </article>`;
}

function filteredContactLeads() {
  const search = document.querySelector('#lead-search').value.trim().toLocaleLowerCase('pt-BR');
  const filter = document.querySelector('#lead-filter').value;
  const stage = document.querySelector('#lead-stage-filter').value;
  const selectedUnit=document.querySelector('#vert-contact-unit')?.value||'';
  const selectedOwner=document.querySelector('#vert-contact-owner')?.value||'';
  return contactLeads.filter((lead) => {
    const matchesFilter = filter === 'all' || (filter === 'marked' ? lead.marked
      : filter === 'unmarked' ? !lead.marked
      : filter === 'ads' ? veioDeAnuncio(lead)
      : filter === 'new-patient' ? ['appointment', 'contact'].includes(lead.lead_type)
      : filter === 'appointment' ? ['appointment', 'patient', 'contact'].includes(lead.lead_type)
      : lead.lead_type === filter);
    const searchable = [lead.name, lead.phone, lead.instagram_handle, lead.profession, lead.button, lead.unit, lead.source_origin, textoBuscaCampanha(lead), ...Object.values(lead.answers || {}), ...(lead.tags || [])].join(' ').toLocaleLowerCase('pt-BR');
    const matchesStage = stage === 'all' || (stage === 'followup'
      ? lead.next_followup_at && new Date(lead.next_followup_at) <= new Date() && !['concluido', 'perdido'].includes(lead.pipeline_status)
      : (lead.pipeline_status || 'novo') === stage);
    return matchesFilter && matchesStage && (!selectedUnit||lead.unit===selectedUnit) && (!selectedOwner||(lead.assigned_to||'')===selectedOwner||(selectedOwner==='__unassigned'&&!lead.assigned_to)) && (!search || searchable.includes(search));
  });
}

const stageLabels = { novo: 'Novo', em_contato: 'Em contato', agendado: 'Agendado', concluido: 'Concluído', perdido: 'Perdido' };

function renderCrmSummary() {
  const counts = Object.fromEntries(Object.keys(stageLabels).map((key) => [key, contactLeads.filter((lead) => (lead.pipeline_status || 'novo') === key).length]));
  const due = contactLeads.filter((lead) => lead.next_followup_at && new Date(lead.next_followup_at) <= new Date() && !['concluido', 'perdido'].includes(lead.pipeline_status)).length;
  document.querySelector('#crm-summary').innerHTML = `<button type="button" data-stage="novo"><span>Novos</span><strong>${counts.novo}</strong></button><button type="button" data-stage="em_contato"><span>Em contato</span><strong>${counts.em_contato}</strong></button><button type="button" data-stage="agendado"><span>Agendados</span><strong>${counts.agendado}</strong></button><button type="button" data-stage="followup"><span>Retornos vencidos</span><strong>${due}</strong></button>`;
}

function renderContactList() {
  const list = document.querySelector('#leads-list');
  const leads = filteredContactLeads();
  if (!leads.length) {
    list.innerHTML = contactLeads.length
      ? '<div class="empty-state"><strong>Nenhum contato encontrado</strong><p>Ajuste a busca ou o filtro.</p></div>'
      : '<div class="empty-state"><strong>Nenhum contato recebido ainda</strong><p>Os novos contatos aparecerão aqui.</p></div>';
  } else {
    list.innerHTML = `<div class="lead-list-heading" aria-hidden="true"><span></span><span>Nome</span><span>Telefone</span><span>Interesse</span><span>Unidade</span><span>Etapa</span><span>Responsável</span><span>Ações</span></div>${leads.map(renderLeadRow).join('')}`;
  }
  updateLeadSelectionBar();
}

function renderLeadRow(lead) {
  const digits = String(lead.phone).replace(/\D/g, '');
  const journey = visitorJourneys.find((item) => item.visitorId === lead.visitor_id);
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(lead.created_at));
  const tags = (lead.tags || []).map((tag) => `<span class="lead-tag">${escapeHtml(tag)}</span>`).join('');
  const answers = formatLeadAnswers(lead.answers);
  const stage = lead.pipeline_status || 'novo';
  const followup = lead.next_followup_at ? new Intl.DateTimeFormat('pt-BR', { dateStyle:'short', timeStyle:'short' }).format(new Date(lead.next_followup_at)) : '';
  const due = followup && new Date(lead.next_followup_at) <= new Date() && !['concluido', 'perdido'].includes(stage);
  const initials=String(lead.name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0]).join('');
  return `<article class="lead-row vert-contact-row${lead.marked?' is-marked':''}" data-lead-id="${escapeHtml(lead.id)}">
    <label class="lead-row__select"><input class="lead-select" type="checkbox" ${selectedLeadIds.has(lead.id)?'checked':''} aria-label="Selecionar ${escapeHtml(lead.name)}"></label>
    <button type="button" class="vert-contact-name" data-open-lead="${escapeHtml(lead.id)}"><span class="ops-avatar">${escapeHtml(initials)}</span><strong>${escapeHtml(lead.name)}</strong></button>
    <a class="vert-contact-phone" href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">${escapeHtml(lead.phone)}</a>
    <span class="vert-contact-interest" title="${escapeHtml(lead.course_title||lead.answers?.interesse||lead.button)}">${escapeHtml(lead.course_title||lead.answers?.interesse||lead.button)}</span>
    <span class="vert-contact-unit">${escapeHtml(lead.unit||'A definir')}</span>
    <span class="crm-stage crm-stage--${escapeHtml(stage)}">${escapeHtml(stageLabels[stage]||stage)}</span>
    <span class="vert-contact-owner">${escapeHtml(lead.assigned_to||'Não atribuído')}</span>
    <details class="vert-row-menu"><summary aria-label="Ações de ${escapeHtml(lead.name)}">•••</summary><div>
    <button type="button" data-open-lead="${escapeHtml(lead.id)}">Abrir ficha</button>
    <button type="button" data-lead-action="edit">Editar contato</button>
    <button type="button" data-lead-action="tag">Etiquetas</button>
    <button type="button" data-lead-action="mark">${lead.marked?'Desmarcar':'Marcar contato'}</button>
    <button type="button" class="is-danger" data-lead-action="delete">Excluir contato</button></div></details>
  </article>`;

}

function formatLeadAnswers(answers) {
  if (!answers || typeof answers !== 'object') return '';
  const labels = { perfil:'Perfil', cidade:'Cidade', profissao:'Profissão', ja_fez_curso:'Já fez curso', interesse:'Interesse',
    finalidade:'Finalidade', frequencia:'Frequência', situacao:'Paciente', unidade:'Unidade', periodo_graduacao:'Graduação' };
  return Object.entries(answers).filter(([key, value]) => labels[key] && value !== '' && value != null)
    .map(([key, value]) => `${labels[key]}: ${typeof value === 'boolean' ? (value ? 'Sim' : 'Não') : value}`).join(' · ');
}

function renderFormationLeadCard(lead) {
  const digits = String(lead.phone).replace(/\D/g, '');
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(lead.created_at));
  const dentist = lead.is_dentist === true ? 'Dentista' : lead.is_dentist === false ? 'Estudante de Odontologia' : 'Perfil não informado';
  const previousCourse = lead.has_previous_course === true ? 'Já fez curso' : lead.has_previous_course === false ? 'Primeiro curso' : 'Curso anterior não informado';
  return `<article class="lead-card lead-card--formation"><div><small>${escapeHtml(date)} · Formação</small><strong>${escapeHtml(lead.name)}</strong><span>${escapeHtml(lead.course_title || lead.button)}</span><ul><li>${escapeHtml(dentist)}</li><li>${escapeHtml(previousCourse)}</li>${formatLeadAnswers(lead.answers) ? `<li>${escapeHtml(formatLeadAnswers(lead.answers))}</li>` : ''}</ul></div><div><small>${escapeHtml(lead.phone)}</small><a href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">Chamar no WhatsApp <span>→</span></a></div></article>`;
}

document.querySelector('#refresh-leads').addEventListener('click', () => void loadLeads());
document.querySelector('#refresh-accesses').addEventListener('click', () => { void loadLeads(); void loadMetrics(); });
document.querySelector('#refresh-formation-leads').addEventListener('click', () => void loadLeads());
document.querySelector('#lead-search').addEventListener('input', renderContactList);
document.addEventListener('change',e=>{if(['vert-contact-unit','vert-contact-owner'].includes(e.target.id))renderContactList();});
document.querySelector('#lead-filter').addEventListener('change', renderContactList);
document.querySelector('#lead-stage-filter').addEventListener('change', renderContactList);
document.querySelector('#crm-summary').addEventListener('click', (event) => {
  const stage = event.target.closest('[data-stage]')?.dataset.stage;
  if (!stage) return;
  document.querySelector('#lead-stage-filter').value = stage;
  renderContactList();
});
document.querySelector('#journey-search').addEventListener('input', renderVisitorJourneys);
document.querySelector('#journey-filter').addEventListener('change', renderVisitorJourneys);

function updateLeadSelectionBar() {
  const visible = filteredContactLeads();
  const visibleSelected = visible.filter((lead) => selectedLeadIds.has(lead.id)).length;
  const selectAll = document.querySelector('#select-all-leads');
  selectAll.checked = visible.length > 0 && visibleSelected === visible.length;
  selectAll.indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
  document.querySelector('#lead-selection-count').textContent = `${selectedLeadIds.size} ${selectedLeadIds.size === 1 ? 'selecionado' : 'selecionados'}`;
  ['#tag-selected-leads', '#mark-selected-leads', '#delete-selected-leads'].forEach((selector) => {
    document.querySelector(selector).disabled = selectedLeadIds.size === 0;
  });
}

document.querySelector('#select-all-leads').addEventListener('change', (event) => {
  filteredContactLeads().forEach((lead) => event.target.checked ? selectedLeadIds.add(lead.id) : selectedLeadIds.delete(lead.id));
  renderContactList();
});

document.querySelector('#leads-list').addEventListener('change', (event) => {
  if (!event.target.matches('.lead-select')) return;
  const id = event.target.closest('[data-lead-id]')?.dataset.leadId;
  if (!id) return;
  event.target.checked ? selectedLeadIds.add(id) : selectedLeadIds.delete(id);
  updateLeadSelectionBar();
});

document.querySelector('#leads-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-lead-action]');
  if (!button) return;
  const id = button.closest('[data-lead-id]')?.dataset.leadId;
  const lead = contactLeads.find((item) => item.id === id);
  if (!lead) return;
  if (button.dataset.leadAction === 'mark') void setLeadsMarked([id], !lead.marked);
  if (button.dataset.leadAction === 'tag') openLeadDialog('tag', [id]);
  if (button.dataset.leadAction === 'edit') openLeadDialog('edit', [id]);
  if (button.dataset.leadAction === 'delete') void deleteLeads([id]);
});

async function setLeadsMarked(ids, marked) {
  const { data, error } = await supabase.from('digital_card_leads').update({ marked, updated_at: new Date().toISOString() }).in('id', ids).select('id');
  if (error || data?.length !== ids.length) {
    window.alert(`Não foi possível ${marked ? 'marcar' : 'desmarcar'}: ${error?.message || 'permissão insuficiente.'}`);
    return;
  }
  contactLeads = contactLeads.map((lead) => ids.includes(lead.id) ? { ...lead, marked } : lead);
  renderContactList();
}

async function deleteLeads(ids) {
  const label = ids.length === 1 ? 'este contato' : `estes ${ids.length} contatos`;
  if (!window.confirm(`Excluir ${label}? Esta ação não pode ser desfeita.`)) return;
  const { data, error } = await supabase.from('digital_card_leads').delete().in('id', ids).select('id');
  if (error || data?.length !== ids.length) {
    window.alert(`Não foi possível excluir: ${error?.message || 'permissão insuficiente.'}`);
    return;
  }
  contactLeads = contactLeads.filter((lead) => !ids.includes(lead.id));
  ids.forEach((id) => selectedLeadIds.delete(id));
  renderContactList();
  renderCrmSummary();
  operations?.setLeads(contactLeads);
  void loadMetrics();
}

function normalizedTags(value) {
  return [...new Set(String(value).split(',').map((tag) => tag.trim()).filter(Boolean))].slice(0, 20);
}

function openLeadDialog(mode, ids) {
  const dialog = document.querySelector('#lead-dialog');
  const lead = contactLeads.find((item) => item.id === ids[0]);
  leadDialogMode = mode;
  dialog.dataset.ids = ids.join(',');
  document.querySelector('#lead-dialog-feedback').textContent = '';
  document.querySelector('#lead-dialog-fields').hidden = mode === 'tag';
  document.querySelector('#lead-dialog-mark').hidden = mode === 'tag';
  document.querySelector('#lead-dialog-title').textContent = mode === 'tag' ? `Etiquetar ${ids.length === 1 ? 'contato' : `${ids.length} contatos`}` : 'Editar contato';
  document.querySelector('#lead-edit-name').value = lead?.name || '';
  document.querySelector('#lead-edit-phone').value = lead?.phone || '';
  document.querySelector('#lead-edit-instagram').value = lead?.instagram_handle || '';
  document.querySelector('#lead-edit-profession').value = lead?.profession || '';
  document.querySelector('#lead-edit-age').value = lead?.age_range || '';
  document.querySelector('#lead-edit-gender').value = lead?.gender || '';
  document.querySelector('#lead-edit-stage').value = lead?.pipeline_status || 'novo';
  document.querySelector('#lead-edit-followup').value = lead?.next_followup_at ? new Date(new Date(lead.next_followup_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  document.querySelector('#lead-edit-notes').value = lead?.internal_notes || '';
  document.querySelector('#lead-edit-tags').value = mode === 'tag' && ids.length > 1 ? '' : (lead?.tags || []).join(', ');
  document.querySelector('#lead-edit-marked').checked = Boolean(lead?.marked);
  dialog.showModal();
  (mode === 'tag' ? document.querySelector('#lead-edit-tags') : document.querySelector('#lead-edit-name')).focus();
}

function closeLeadDialog() {
  document.querySelector('#lead-dialog').close();
}

document.querySelector('#close-lead-dialog').addEventListener('click', closeLeadDialog);
document.querySelector('#cancel-lead-dialog').addEventListener('click', closeLeadDialog);
document.querySelector('#tag-selected-leads').addEventListener('click', () => openLeadDialog('tag', [...selectedLeadIds]));
document.querySelector('#mark-selected-leads').addEventListener('click', () => void setLeadsMarked([...selectedLeadIds], true));
document.querySelector('#delete-selected-leads').addEventListener('click', () => void deleteLeads([...selectedLeadIds]));

document.querySelector('#lead-dialog-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const dialog = document.querySelector('#lead-dialog');
  const ids = dialog.dataset.ids.split(',').filter(Boolean);
  const tags = normalizedTags(document.querySelector('#lead-edit-tags').value);
  const changes = leadDialogMode === 'tag'
    ? { tags, updated_at: new Date().toISOString() }
    : {
        name: document.querySelector('#lead-edit-name').value.trim(),
        phone: document.querySelector('#lead-edit-phone').value.trim(),
        instagram_handle: document.querySelector('#lead-edit-instagram').value.trim() || null,
        profession: document.querySelector('#lead-edit-profession').value.trim() || null,
        age_range: document.querySelector('#lead-edit-age').value || null,
        gender: document.querySelector('#lead-edit-gender').value || null,
        pipeline_status: document.querySelector('#lead-edit-stage').value,
        next_followup_at: document.querySelector('#lead-edit-followup').value ? new Date(document.querySelector('#lead-edit-followup').value).toISOString() : null,
        internal_notes: document.querySelector('#lead-edit-notes').value.trim() || null,
        tags,
        marked: document.querySelector('#lead-edit-marked').checked,
        updated_at: new Date().toISOString(),
      };
  if (leadDialogMode === 'edit' && (!changes.name || !changes.phone)) return;
  const save = document.querySelector('#save-lead-dialog');
  save.disabled = true;
  document.querySelector('#lead-dialog-feedback').textContent = 'Salvando…';
  const { data, error } = await supabase.from('digital_card_leads').update(changes).in('id', ids).select('id');
  save.disabled = false;
  if (error || data?.length !== ids.length) {
    document.querySelector('#lead-dialog-feedback').textContent = error?.message || 'Não foi possível salvar todas as alterações.';
    return;
  }
  contactLeads = contactLeads.map((lead) => ids.includes(lead.id) ? { ...lead, ...changes } : lead);
  closeLeadDialog();
  renderContactList();
  renderCrmSummary();
  operations?.setLeads(contactLeads);
});

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

document.querySelector('#export-leads').addEventListener('click', () => {
  const filtered = filteredContactLeads();
  const rows = selectedLeadIds.size ? contactLeads.filter((lead) => selectedLeadIds.has(lead.id)) : filtered;
  if (!rows.length) {
    window.alert('Não há contatos para exportar.');
    return;
  }
  const header = ['Nome', 'Telefone', 'Instagram', 'Profissão', 'Faixa etária', 'Sexo', 'Tipo', 'Origem', 'Unidade', 'Respostas', 'Origem do acesso', 'Recebido em', 'Etapa', 'Próximo retorno', 'Notas internas', 'Marcado', 'Etiquetas', ...CABECALHO_CSV_CAMPANHA];
  const csvRows = rows.map((lead) => [lead.name, lead.phone, lead.instagram_handle, lead.profession, lead.age_range, lead.gender, lead.lead_type, lead.button, lead.unit, formatLeadAnswers(lead.answers), lead.source_origin, lead.created_at, stageLabels[lead.pipeline_status || 'novo'], lead.next_followup_at, lead.internal_notes, lead.marked ? 'Sim' : 'Não', (lead.tags || []).join('; '), ...linhaCsvCampanha(lead)]);
  const csv = '\uFEFF' + [header, ...csvRows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `contatos-instituto-vert-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  // O Safari do iPhone precisa de tempo para iniciar o download antes da URL temporária ser liberada.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelector('#export-journeys').addEventListener('click', () => {
  const rows = filteredVisitorJourneys();
  if (!rows.length) return window.alert('Não há acessos para exportar.');
  const header = ['Pessoa', 'Instagram', 'Telefone', 'Etapa', 'Visualizações', 'Cliques', 'Botões', 'Origem', 'Dispositivo', 'Primeiro acesso', 'Último acesso'];
  const csvRows = rows.map((journey) => [journey.lead?.name || '', journey.instagram, journey.lead?.phone || '', journey.stage === 'identified' ? 'Enviou contato' : journey.stage === 'clicked' ? 'Clicou' : 'Só visualizou', journey.views, journey.clicks, journey.buttons.map(readableButton).join('; '), journey.origin, journey.device, journey.firstAt, journey.lastAt]);
  const csv = '\uFEFF' + [header, ...csvRows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `acessos-instituto-vert-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});

preview.addEventListener('load', sendPreview);

saveButton.addEventListener('click', async () => {
  if (!session || !content) return;
  saveButton.classList.add('is-saving');
  setStatus('Salvando…');
  const { error } = await supabase.from('digital_card_content').upsert({
    slug: 'instituto-vert', content, updated_at: new Date().toISOString(), updated_by: session.user.id,
  }, { onConflict: 'slug' });
  saveButton.classList.remove('is-saving');
  if (error) {
    setStatus(`Não foi possível salvar: ${error.message}`, 'error');
    return;
  }
  dirty = false;
  setStatus('Publicado agora', 'saved');
});

window.addEventListener('beforeunload', (event) => {
  if (!dirty) return;
  event.preventDefault();
});

async function openAdmin(nextSession, passwordJustConfigured = false) {
  if (loadingAdmin) return;
  loadingAdmin = true;
  session = nextSession;
  const access = await supabase.from('digital_card_admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  if (access.error || !access.data) {
    await supabase.auth.signOut();
    loginFeedback.textContent = 'Este e-mail não possui autorização.';
    showLogin();
    loadingAdmin = false;
    return;
  }
  if (!passwordJustConfigured && session.user.user_metadata?.card_password_configured !== true) {
    showPasswordSetup();
    loadingAdmin = false;
    return;
  }
  showAdmin();
  await carregarPermissoes(supabase);
  aplicarPermissoes();
  if (!primeiraSecaoPermitida()) {
    setStatus('Seu acesso ainda não foi configurado. Peça à diretoria para definir o que você pode ver.', 'error');
  }
  activatePanel(new URLSearchParams(window.location.search).get('section') || adminApp.dataset.activeSection || 'visao-geral');
  void loadMetrics();
  void loadLeads();
  setStatus('Carregando…');
  try {
    const data = await loadCardContent();
    content = data.content;
    content.company ||= {};
    content.formationSettings ||= {};
    content.formations = (content.formations || []).filter((item) => !isCloseFriendsFormation(item));
    renderAll();
    aplicarPermissoes(); // as listas do cartão foram redesenhadas
    setDirty(false);
  } catch (error) {
    setStatus(`Erro ao carregar: ${error.message}`, 'error');
  }
  loadingAdmin = false;
}

async function start() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return showLogin();
  await openAdmin(data.session);
}

supabase.auth.onAuthStateChange((_event, nextSession) => {
  session = nextSession;
  if (nextSession && adminApp.hidden) setTimeout(() => void openAdmin(nextSession), 0);
});

// O funil avança sozinho pelo WhatsApp (gatilho no banco). Enquanto o painel
// está aberto, busca as mudanças a cada minuto e ao voltar para a aba, sem
// atrapalhar quem está editando ou digitando.
let leadsSignature = '';
async function refreshLeadsIfChanged() {
  if (!session || adminApp.hidden || document.hidden || loadingAdmin) return;
  if (document.querySelector('dialog[open]')) return;
  const active = document.activeElement;
  if (active && adminApp.contains(active) && active.matches('input, textarea, select, [contenteditable="true"]')) return;
  const { data, count, error } = await supabase.from('digital_card_leads')
    .select('updated_at', { count: 'exact' }).order('updated_at', { ascending: false, nullsFirst: false }).limit(1);
  if (error) return;
  const signature = `${count}|${data?.[0]?.updated_at || ''}`;
  if (!leadsSignature) { leadsSignature = signature; return; }
  if (signature === leadsSignature) return;
  leadsSignature = signature;
  await loadLeads({ silent: true });
}
setInterval(() => void refreshLeadsIfChanged(), 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshLeadsIfChanged(); });

operations = initOperations({ supabase, refresh: loadLeads, activatePanel, getSession: () => session });
initTabbar();
workspace = initWorkspace({supabase,getLeads:()=>contactLeads,getSession:()=>session,activatePanel,refresh:loadLeads});
avisos = initAvisos({ supabase });
googleAds = initGoogleAds({ supabase });
start();

