// Serve ao Google Ads o CSV de conversões off-line "Avaliação agendada (site)".
// O Google busca este endereço numa programação (Metas > Uploads > Programações > HTTPS)
// com usuário e senha (autenticação básica). A senha fica no banco e só a diretoria
// a vê no painel; a conferência é feita por site_google_ads_csv, que só a service role chama.
// Precisa ser publicada sem verificação de JWT (o Google não envia token do Supabase).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const USUARIO = 'googleads';

const negar = () => new Response('Acesso negado.\n', {
  status: 401,
  headers: { 'WWW-Authenticate': 'Basic realm="google-ads-conversoes", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

function credenciais(req: Request): { usuario: string; senha: string } | null {
  const cabecalho = req.headers.get('Authorization') ?? '';
  if (!cabecalho.startsWith('Basic ')) return null;
  try {
    const texto = new TextDecoder().decode(Uint8Array.from(atob(cabecalho.slice(6).trim()), (c) => c.charCodeAt(0)));
    const separador = texto.indexOf(':');
    if (separador < 0) return null;
    return { usuario: texto.slice(0, separador), senha: texto.slice(separador + 1) };
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Método não permitido.\n', { status: 405, headers: { Allow: 'GET, HEAD' } });

  const acesso = credenciais(req);
  if (!acesso || acesso.usuario !== USUARIO || !acesso.senha || acesso.senha.length > 200) return negar();

  const banco = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await banco.rpc('site_google_ads_csv', { p_senha: acesso.senha });
  if (error) {
    if (String(error.message).includes('nao_autorizado')) return negar();
    console.error('site_google_ads_csv falhou', error.code);
    return new Response('Erro ao gerar o arquivo.\n', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  return new Response(req.method === 'HEAD' ? null : String(data ?? ''), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'inline; filename="avaliacoes-agendadas.csv"',
      'Cache-Control': 'no-store',
    },
  });
});
