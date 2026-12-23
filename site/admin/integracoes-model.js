// Estado de cada integração da aba Integrações, a partir do que o banco devolve.
// Funções puras: recebem os dados e a hora atual, devolvem rótulo, tom e fatos.
// Tons: 'ok' (funcionando), 'alerta' (precisa de atenção), 'erro', 'neutro'.

const DIA = 86400000;
const diasDesde = (valor, agora) => (valor ? Math.floor((agora - new Date(valor).getTime()) / DIA) : null);

/** WhatsApp: estado da conexão usada nos avisos de lead novo. */
export function estadoWhatsApp(conexao, falhou = false) {
  if (falhou) return { rotulo: 'Não foi possível consultar', tom: 'neutro' };
  if (!conexao?.id) return { rotulo: 'Sem conexão configurada', tom: 'neutro' };
  if (conexao.status === 'connected') return { rotulo: 'Conectado', tom: 'ok' };
  if (conexao.status === 'connecting') return { rotulo: 'Conectando', tom: 'alerta' };
  if (conexao.status === 'disconnected') return { rotulo: 'Desconectado', tom: 'erro' };
  return { rotulo: 'Estado desconhecido', tom: 'neutro' };
}

/**
 * Instagram: a sincronização roda a cada 6 horas. Se o perfil mais antigo está
 * há mais de 2 dias sem dados novos, a autorização provavelmente venceu.
 */
export function estadoInstagram(perfis, falhou = false, agora = Date.now()) {
  if (falhou) return { rotulo: 'Não foi possível consultar', tom: 'neutro', diasParado: null };
  const dias = (perfis || []).map((p) => diasDesde(p.atualizado_em, agora));
  if (!dias.length || dias.some((d) => d === null)) return { rotulo: 'Ainda não sincronizado', tom: 'alerta', diasParado: null };
  const diasParado = Math.max(...dias);
  if (diasParado > 2) return { rotulo: `Parado há ${diasParado} dias`, tom: 'alerta', diasParado };
  return { rotulo: 'Sincronizando', tom: 'ok', diasParado };
}

/** ChatGPT ou Claude: funcionando se houve resposta nos últimos 7 dias. */
export function estadoIA(uso, falhou = false, agora = Date.now()) {
  if (falhou) return { rotulo: 'Estado indisponível', tom: 'neutro' };
  if (!uso?.ultima_tentativa) return { rotulo: 'Sem uso registrado', tom: 'neutro' };
  const desdeResposta = diasDesde(uso.ultima_resposta, agora);
  if (desdeResposta !== null && desdeResposta <= 7) return { rotulo: 'Funcionando', tom: 'ok' };
  if (desdeResposta === null) return { rotulo: 'Tentou e não respondeu', tom: 'alerta' };
  return { rotulo: `Sem resposta há ${desdeResposta} dias`, tom: 'alerta' };
}

/** Quantas integrações pedem atenção, para o resumo do topo. */
export function contarAtencao(estados) {
  return estados.filter((e) => e.tom === 'alerta' || e.tom === 'erro').length;
}

export const dolar = (valor) => `US$ ${Number(valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
