import test from 'node:test';
import assert from 'node:assert/strict';
import { contarAtencao, dolar, estadoIA, estadoInstagram, estadoWhatsApp } from './integracoes-model.js';

const agora = new Date('2026-12-23T12:00:00Z').getTime();

test('WhatsApp: conectado, desconectado, sem conexão e falha na consulta', () => {
  assert.deepEqual(estadoWhatsApp({ id: 'a', status: 'connected' }), { rotulo: 'Conectado', tom: 'ok' });
  assert.equal(estadoWhatsApp({ id: 'a', status: 'disconnected' }).tom, 'erro');
  assert.equal(estadoWhatsApp({ id: 'a', status: 'connecting' }).tom, 'alerta');
  assert.equal(estadoWhatsApp(null).rotulo, 'Sem conexão configurada');
  assert.equal(estadoWhatsApp({ id: 'a', status: 'connected' }, true).tom, 'neutro');
});

test('Instagram: sincronização em dia fica ok', () => {
  const estado = estadoInstagram([{ atualizado_em: '2026-12-23T06:00:00Z' }, { atualizado_em: '2026-12-22T18:00:00Z' }], false, agora);
  assert.equal(estado.tom, 'ok');
  assert.equal(estado.rotulo, 'Sincronizando');
});

test('Instagram: vale o perfil mais atrasado e avisa há quantos dias parou', () => {
  const estado = estadoInstagram([{ atualizado_em: '2026-10-05T03:17:00Z' }, { atualizado_em: '2026-12-23T06:00:00Z' }], false, agora);
  assert.equal(estado.tom, 'alerta');
  assert.equal(estado.diasParado, 79);
  assert.equal(estado.rotulo, 'Parado há 79 dias');
});

test('Instagram: sem perfis, perfil nunca sincronizado e falha na consulta', () => {
  assert.equal(estadoInstagram([], false, agora).rotulo, 'Ainda não sincronizado');
  assert.equal(estadoInstagram([{ atualizado_em: null }], false, agora).tom, 'alerta');
  assert.equal(estadoInstagram([{ atualizado_em: '2026-12-23T06:00:00Z' }], true, agora).tom, 'neutro');
});

test('IA: respondeu nos últimos 7 dias é funcionando', () => {
  const uso = { ultima_resposta: '2026-12-23T09:00:00Z', ultima_tentativa: '2026-12-23T09:00:00Z' };
  assert.deepEqual(estadoIA(uso, false, agora), { rotulo: 'Funcionando', tom: 'ok' });
});

test('IA: tentativa sem nenhuma resposta pede atenção', () => {
  const uso = { ultima_resposta: null, ultima_tentativa: '2026-12-22T16:37:00Z' };
  assert.deepEqual(estadoIA(uso, false, agora), { rotulo: 'Tentou e não respondeu', tom: 'alerta' });
});

test('IA: resposta antiga, nenhum uso e função ausente no banco', () => {
  assert.equal(estadoIA({ ultima_resposta: '2026-12-01T09:00:00Z', ultima_tentativa: '2026-12-20T09:00:00Z' }, false, agora).rotulo, 'Sem resposta há 22 dias');
  assert.deepEqual(estadoIA(undefined, false, agora), { rotulo: 'Sem uso registrado', tom: 'neutro' });
  assert.deepEqual(estadoIA({ ultima_tentativa: '2026-12-23T09:00:00Z' }, true, agora), { rotulo: 'Estado indisponível', tom: 'neutro' });
});

test('resumo conta só alerta e erro; dólar em formato brasileiro', () => {
  assert.equal(contarAtencao([{ tom: 'ok' }, { tom: 'alerta' }, { tom: 'erro' }, { tom: 'neutro' }]), 2);
  assert.equal(dolar(5.332684), 'US$ 5,33');
  assert.equal(dolar(null), 'US$ 0,00');
});
