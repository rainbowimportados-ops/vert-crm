/**
 * Cartão "Envio de agendados ao Google Ads" (painel Origens).
 * Mostra à diretoria o endereço, o usuário e a senha que o Google Ads usa para buscar,
 * todo dia, as avaliações agendadas por quem clicou num anúncio (conversão off-line).
 * Os dados vêm de site_google_ads_painel, que recusa quem não é diretoria: nesse caso
 * o cartão fica escondido. O arquivo em si leva só o código do clique e o horário.
 */
import { SUPABASE_URL } from '../lib/supabase.js';

const ENDERECO = `${SUPABASE_URL}/functions/v1/google-ads-conversoes`;
const safe = (value = '') => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function initGoogleAds({ supabase }) {
  const caixa = document.querySelector('#google-ads-envio');
  if (!caixa) return { activate() {} };
  let dados = null;
  let senhaVisivel = false;

  function linha(rotulo, valor, copiar, extra = '') {
    return `<div class="gads-linha"><span class="gads-rotulo">${safe(rotulo)}</span><code class="gads-valor">${safe(valor)}</code>${extra}<button type="button" class="small-action" data-gads-copiar="${safe(copiar)}">Copiar</button></div>`;
  }

  function render(mensagem = '') {
    if (!dados) return;
    const ultimo = dados.ultimo_acesso
      ? `Última busca do Google: ${dataHora.format(new Date(dados.ultimo_acesso))} · ${Number(dados.ultimo_total) || 0} conversão(ões) no arquivo.`
      : 'O Google ainda não buscou o arquivo. Faça a programação abaixo.';
    const senha = senhaVisivel ? dados.senha : '•'.repeat(12);
    caixa.hidden = false;
    caixa.innerHTML = `
      <div class="panel__heading"><div><p class="eyebrow">Google Ads</p><h3>Envio de quem agendou</h3></div></div>
      <p class="helper">Quem chega por um anúncio do Google e vira <strong>Agendado</strong> no funil (pelo WhatsApp ou à mão) é enviado ao Google Ads como a conversão <strong>${safe(dados.nome_conversao)}</strong>. Vai só o código do clique e o horário do agendamento: nenhum nome ou telefone sai do painel.</p>
      <p class="helper"><strong>${Number(dados.prontas) || 0}</strong> agendamento(s) pronto(s) para envio · ${Number(dados.com_clique) || 0} contato(s) vieram de anúncio nos últimos 90 dias.<br>${safe(ultimo)}</p>
      ${linha('Endereço (HTTPS)', ENDERECO, ENDERECO)}
      ${linha('Usuário', dados.usuario, dados.usuario)}
      ${linha('Senha', senha, dados.senha, `<button type="button" class="small-action" data-gads-ver>${senhaVisivel ? 'Ocultar' : 'Mostrar'}</button>`)}
      <details class="gads-passos"><summary>Como ligar no Google Ads (uma vez)</summary><ol>
        <li>Em <strong>Metas › Conversões › Resumo</strong>, clique em <strong>+ Nova ação de conversão › Importar › Outras fontes de dados ou CRMs › Acompanhar conversões de cliques</strong>.</li>
        <li>Dê o nome <strong>${safe(dados.nome_conversao)}</strong> (exatamente assim), categoria <strong>Agendar</strong> (ou Lead qualificado), sem valor, contagem <strong>Uma</strong>, janela de clique de <strong>90 dias</strong>.</li>
        <li>Em <strong>Metas › Uploads › Programações</strong>, crie uma programação com origem <strong>HTTPS</strong>, cole o endereço, o usuário e a senha acima e escolha <strong>diária</strong>.</li>
        <li>Clique em <strong>Visualizar</strong> para conferir. Enquanto ninguém agendado veio de anúncio, o arquivo vem só com o cabeçalho; isso é normal.</li>
      </ol></details>
      <div class="ws-toolbar"><button type="button" class="small-action" data-gads-nova>Gerar nova senha</button><button type="button" class="small-action" data-gads-atualizar>Atualizar</button></div>
      ${mensagem ? `<p class="helper" role="status">${safe(mensagem)}</p>` : ''}`;
  }

  async function carregar(novaSenha = false, mensagem = '') {
    const { data, error } = await supabase.rpc('site_google_ads_painel', { p_nova_senha: novaSenha });
    if (error) {
      // Sem permissão (não é diretoria) ou função ainda não publicada: o cartão some.
      caixa.hidden = true;
      caixa.innerHTML = '';
      return;
    }
    dados = data;
    render(mensagem);
  }

  caixa.addEventListener('click', async (event) => {
    const alvo = event.target.closest('button');
    if (!alvo) return;
    if (alvo.dataset.gadsCopiar !== undefined) {
      try { await navigator.clipboard.writeText(alvo.dataset.gadsCopiar); render('Copiado.'); }
      catch { render('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    } else if (alvo.hasAttribute('data-gads-ver')) {
      senhaVisivel = !senhaVisivel;
      render();
    } else if (alvo.hasAttribute('data-gads-atualizar')) {
      void carregar();
    } else if (alvo.hasAttribute('data-gads-nova')) {
      if (!window.confirm('Gerar uma nova senha? A programação do Google Ads para de funcionar até você colar a nova senha lá.')) return;
      senhaVisivel = true;
      void carregar(true, 'Nova senha gerada. Atualize a programação no Google Ads.');
    }
  });

  return { activate(secao) { if (secao === 'origens') void carregar(); } };
}
