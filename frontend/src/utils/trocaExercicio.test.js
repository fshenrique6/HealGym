import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classificarRespostaAlternativas,
  estadoTrocaPrevia,
  exercicioIniciado,
  falhaAoConsultar,
  lerSubstituicoes,
  podeTrocarExercicio,
  treinoEncerrado,
} from './trocaExercicio.js';

test('série preenchida sem conclusão não inicia o exercício', () => {
  assert.equal(
    exercicioIniciado({
      series: [{ numero: 1, carga: 40, repeticoes: 8, concluida: false }],
    }),
    false,
  );
  assert.equal(
    exercicioIniciado({ aquecimento: { carga: 20, repeticoes: 12, concluida: false } }),
    false,
  );
});

test('primeira série concluída, exercício parcial e exercício completo bloqueiam a troca', () => {
  assert.equal(exercicioIniciado({ series: [{ concluida: true }] }), true);
  assert.equal(
    exercicioIniciado({
      series: [
        { concluida: true, carga: 40, repeticoes: 8 },
        { concluida: false, carga: 40, repeticoes: 8 },
      ],
    }),
    true,
  );
  assert.equal(
    exercicioIniciado({
      series: [{ concluida: true }, { concluida: true }, { concluida: true }],
    }),
    true,
  );
  assert.equal(exercicioIniciado({ aquecimento: { concluida: true, carga: 20 } }), true);
});

test('treino finalizado não aceita troca', () => {
  assert.equal(treinoEncerrado({ realizado: true }, null), true);
  assert.equal(treinoEncerrado({ realizado: false }, { status: 'concluida' }), true);
  assert.equal(treinoEncerrado({ realizado: false }, { status: 'em_andamento' }), false);
});

test('botão só aparece com alternativa válida e exercício não iniciado', () => {
  const consulta = { estado: 'pronto', opcoes: [{ exercicioId: 'supino' }] };
  assert.equal(podeTrocarExercicio({ editavel: true, iniciado: false, consulta }), true);
  assert.equal(podeTrocarExercicio({ editavel: true, iniciado: true, consulta }), false);
  assert.equal(
    podeTrocarExercicio({ editavel: true, iniciado: false, consulta: { estado: 'pronto', opcoes: [] } }),
    false,
  );
  assert.equal(podeTrocarExercicio({ editavel: false, iniciado: false, consulta }), false);
});

test('falha ao consultar alternativas não é tratada como ausência de opções', () => {
  const erro = lerSubstituicoes(null);
  assert.equal(erro.estado, 'erro');
  assert.equal(podeTrocarExercicio({ editavel: true, iniciado: false, consulta: erro.porUid.a }), false);
  const parcial = lerSubstituicoes({
    data: [
      { uid: 'a', opcoes: [] },
      { uid: 'b', opcoes: [{ exercicioId: 'remada' }] },
      { uid: 'c', iniciado: true },
    ],
  });
  assert.equal(parcial.estado, 'pronto');
  assert.equal(parcial.porUid.a.opcoes.length, 0);
  assert.equal(falhaAoConsultar(parcial.porUid.a), false);
  assert.equal(
    podeTrocarExercicio({ editavel: true, iniciado: false, consulta: parcial.porUid.a }),
    false,
  );
  assert.equal(
    podeTrocarExercicio({ editavel: true, iniciado: false, consulta: parcial.porUid.b }),
    true,
  );
  assert.equal(falhaAoConsultar(parcial.porUid.c), true);
  assert.equal(
    podeTrocarExercicio({ editavel: true, iniciado: false, consulta: parcial.porUid.c }),
    false,
  );
});

test('prévia distingue alternativa, ausência e erro de consulta', () => {
  assert.equal(estadoTrocaPrevia({ temSubstituicao: true }, undefined), 'tem');
  assert.equal(estadoTrocaPrevia({ temSubstituicao: false }, undefined), 'sem');
  assert.equal(estadoTrocaPrevia({ substituicaoConsulta: 'erro' }, undefined), 'erro');
  assert.equal(estadoTrocaPrevia({ temSubstituicao: true }, 'sem'), 'sem');
  assert.equal(classificarRespostaAlternativas({ data: [{ exercicioId: 'prancha' }] }), 'tem');
  assert.equal(classificarRespostaAlternativas({ data: [] }), 'sem');
  assert.equal(classificarRespostaAlternativas({}), 'erro');
  assert.equal(classificarRespostaAlternativas(null), 'erro');
});
