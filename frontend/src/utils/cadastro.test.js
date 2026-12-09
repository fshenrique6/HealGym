import assert from 'node:assert/strict';
import test from 'node:test';
import { falhaDeCadastro, tipoDeRetorno } from './cadastro.js';

test('falha de comunicação não é confundida com código recusado', () => {
  const falha = falhaDeCadastro(new Error('Failed to fetch'));
  assert.equal(falha.tipo, 'comunicacao');
  assert.match(falha.texto, /comunicar com o servidor/);
  assert.doesNotMatch(falha.texto, /\d{6}/);
  const proxy = falhaDeCadastro({
    response: { status: 500, data: {} },
    message: 'Erro na requisição',
  });
  assert.equal(proxy.tipo, 'comunicacao');
  const email = falhaDeCadastro({
    response: { status: 500 },
    message: 'Erro ao enviar e-mail. Tente novamente.',
  });
  assert.equal(email.tipo, 'erro');
  assert.equal(email.texto, 'Erro ao enviar e-mail. Tente novamente.');
});

test('mensagens do servidor classificam sucesso, reenvio e erro sem expor código', () => {
  assert.equal(tipoDeRetorno('Usuário criado com sucesso'), 'sucesso');
  assert.equal(tipoDeRetorno('Enviamos um código de verificação para o seu e-mail.'), 'info');
  assert.equal(tipoDeRetorno('Enviamos um novo código de verificação para o seu e-mail.'), 'info');
  assert.equal(tipoDeRetorno('Código inválido'), 'erro');
  assert.equal(tipoDeRetorno('Código expirado. Solicite um novo código.'), 'erro');
  assert.equal(tipoDeRetorno('Muitas tentativas incorretas. Solicite um novo código.'), 'erro');
  assert.equal(tipoDeRetorno('E-mail já está em uso'), 'erro');
  const daApi = falhaDeCadastro({ response: { status: 400 }, message: 'Código inválido' });
  assert.equal(daApi.tipo, 'erro');
  assert.equal(daApi.texto, 'Código inválido');
  assert.doesNotMatch(daApi.texto, /\d{6}/);
});
