import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STATUS_API,
  formatarUptime,
  montarMensagemStatus,
} from './statusApi.js';

test('o uptime é formatado na maior unidade útil', () => {
  assert.equal(formatarUptime(0), '0s');
  assert.equal(formatarUptime(14), '14s');
  assert.equal(formatarUptime(75), '1m 15s');
  assert.equal(formatarUptime(3725), '1h 2m');
  assert.equal(formatarUptime(90061), '1d 1h');
  assert.equal(formatarUptime(14.9), '14s');
});

test('o uptime inválido não vira texto', () => {
  assert.equal(formatarUptime(undefined), null);
  assert.equal(formatarUptime(null), null);
  assert.equal(formatarUptime('abc'), null);
  assert.equal(formatarUptime(-1), null);
  assert.equal(formatarUptime(Number.NaN), null);
});

test('a mensagem online mostra uptime e consultas quando o backend envia', () => {
  const dados = { uptimeSeconds: 14, requestCount: 1 };
  assert.equal(
    montarMensagemStatus(STATUS_API.ONLINE, dados),
    'API online · Uptime: 14s · Consultas: 1',
  );
});

test('a mensagem online funciona com o backend antigo, que não envia os campos', () => {
  assert.equal(
    montarMensagemStatus(STATUS_API.ONLINE, { database: 'up' }),
    'API online',
  );
  assert.equal(montarMensagemStatus(STATUS_API.ONLINE, null), 'API online');
});

test('zero consultas continua aparecendo, e valor inválido some', () => {
  assert.equal(
    montarMensagemStatus(STATUS_API.ONLINE, {
      uptimeSeconds: 5,
      requestCount: 0,
    }),
    'API online · Uptime: 5s · Consultas: 0',
  );
  assert.equal(
    montarMensagemStatus(STATUS_API.ONLINE, {
      uptimeSeconds: 5,
      requestCount: '7',
    }),
    'API online · Uptime: 5s',
  );
});

test('os demais estados têm mensagem própria', () => {
  assert.equal(
    montarMensagemStatus(STATUS_API.CONECTANDO, null),
    'Conectando...',
  );
  assert.equal(
    montarMensagemStatus(STATUS_API.OFFLINE, null),
    'API indisponível',
  );
  assert.equal(
    montarMensagemStatus(STATUS_API.INSTAVEL, { database: 'down' }),
    'API instável · Banco de dados indisponível',
  );
});