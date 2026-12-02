import assert from 'node:assert/strict';
import test from 'node:test';
import {
  duracaoDoTrecho,
  idDoExercicio,
  listarVideosDemonstracao,
  temVideoDemonstracao,
  videoDoExercicio,
} from './videosDemonstracao.js';

const ESPERADOS = [
  ['medio-supino-reto-com-barra', 'rT7DgCr-3pg', 207, 220],
  ['medio-supino-reto-com-halteres', 'Y_7aHqXeCfQ', 412, 425],
  ['quadriceps_completo-agachamento-com-barra', '1oed-UmAxFs', 86, 99],
  ['anterior-desenvolvimento-com-halteres', 'qEwKCR5JCog', 75, 90],
  ['lateral-elevacao-lateral-com-halteres', '3VcKaXpzqRo', 74, 88],
  ['longa-rosca-direta-com-barra', 'QZEqB6wUPxQ', 258, 272],
];

test('o catálogo cobre exatamente os seis exercícios básicos com trechos curtos', () => {
  const lista = listarVideosDemonstracao();
  assert.equal(lista.length, 6);
  for (const [exercicioId, youtubeId, inicio, fim] of ESPERADOS) {
    const video = videoDoExercicio(exercicioId);
    assert.ok(video, exercicioId);
    assert.equal(video.youtubeId, youtubeId);
    assert.equal(video.inicioSegundos, inicio);
    assert.equal(video.fimSegundos, fim);
    const duracao = duracaoDoTrecho(video);
    assert.ok(duracao >= 8 && duracao <= 15, `${exercicioId} dura ${duracao}s`);
  }
});

test('a busca usa exercicioId estável e ignora exercícios sem vídeo', () => {
  assert.equal(idDoExercicio({ exercicioId: 'medio-supino-reto-com-barra' }), 'medio-supino-reto-com-barra');
  assert.equal(idDoExercicio({ id: 'longa-rosca-direta-com-barra' }), 'longa-rosca-direta-com-barra');
  assert.equal(temVideoDemonstracao({ exercicioId: 'medio-supino-reto-com-barra' }), true);
  assert.equal(temVideoDemonstracao({ exercicioId: 'curta-rosca-scott-com-barra' }), false);
  assert.equal(videoDoExercicio({ exercicioId: 'inexistente' }), null);
  assert.equal(duracaoDoTrecho({ inicioSegundos: 10, fimSegundos: 8 }), 0);
});
