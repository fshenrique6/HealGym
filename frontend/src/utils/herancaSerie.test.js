import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aoEditarCampo,
  aoFocarCampo,
  aoSairCampo,
  camposVisiveis,
  gravacaoDaSerie,
  montarPayload,
  preenchimentoDaSerie,
  preenchimentoDoAquecimento,
  registrosDaExecucao,
  rascunhoManual,
} from './treinoExecucao.js';

function linhasSupino() {
  return [
    { numero: 1, carga: '10', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '', repeticoes: '', rir: null, concluida: false },
    { numero: 3, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
}

test('a primeira série permanece manual', () => {
  const linhas = [{ numero: 1, carga: '', repeticoes: '', rir: null, concluida: false }];
  const serie = preenchimentoDaSerie(linhas, 1, linhas[0]);
  assert.equal(serie.carga, '');
  assert.equal(serie.repeticoes, '');
  assert.equal(serie.concluida, false);
  assert.equal(serie.origemCarga, 'vazia');
  assert.equal(serie.origemRepeticoes, 'vazia');
  assert.equal(rascunhoManual(linhas, 1, '', ''), null);
});

test('concluir a série 1 preenche a série 2 na hora, sem recarregar', () => {
  const vazio = { carga: '', repeticoes: '', origemCarga: 'vazia', origemRepeticoes: 'vazia', herdada: null, concluida: false };
  const toqueSerie1 = {
    chave: 'leg:1:serie',
    carga: '100',
    repeticoes: '10',
    origemCarga: 'manual',
    origemRepeticoes: 'manual',
  };
  const linhas = [
    { numero: 1, carga: '100', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '', repeticoes: '', rir: null, concluida: false },
    { numero: 3, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
  const base2 = preenchimentoDaSerie(linhas, 2, linhas[1]);
  const serie2 = camposVisiveis(base2, toqueSerie1, 'leg:2:serie');
  assert.equal(serie2.carga, '100');
  assert.equal(serie2.repeticoes, '10');
  assert.equal(serie2.concluida, false);
  assert.equal(serie2.origemCarga, 'herdada');
  assert.notEqual(serie2.carga, vazio.carga);

  let carga = aoFocarCampo({ valor: serie2.carga, origem: serie2.origemCarga, herdado: '100' });
  assert.equal(carga.valor, '');
  carga = aoSairCampo(carga);
  assert.equal(carga.valor, '100');
  carga = aoEditarCampo(aoFocarCampo({ valor: '100', origem: 'herdada', herdado: '100' }), '110');
  const reps = aoEditarCampo(aoFocarCampo({ valor: '10', origem: 'herdada', herdado: '10' }), '8');
  const toqueSerie2 = {
    chave: 'leg:2:serie',
    carga: carga.valor,
    repeticoes: reps.valor,
    origemCarga: carga.origem,
    origemRepeticoes: reps.origem,
  };
  linhas[1] = { numero: 2, carga: '110', repeticoes: '8', rir: null, concluida: true };
  const base3 = preenchimentoDaSerie(linhas, 3, linhas[2]);
  const serie3 = camposVisiveis(base3, toqueSerie2, 'leg:3:serie');
  assert.equal(serie3.carga, '110');
  assert.equal(serie3.repeticoes, '8');
  assert.equal(serie3.concluida, false);
  const ainda2 = camposVisiveis(base2, toqueSerie2, 'leg:2:serie');
  assert.equal(ainda2.carga, '110');
  assert.equal(ainda2.origemCarga, 'manual');
});

test('a série seguinte herda a carga e as repetições realizadas na anterior', () => {
  const linhas = linhasSupino();
  const serie = preenchimentoDaSerie(linhas, 2, linhas[1]);
  assert.equal(serie.carga, '10');
  assert.equal(serie.repeticoes, '10');
  assert.equal(serie.concluida, false);
  assert.equal(serie.origemCarga, 'herdada');
  assert.equal(serie.origemRepeticoes, 'herdada');
});

test('a terceira série usa o que foi realizado na segunda, não na primeira', () => {
  const linhas = [
    { numero: 1, carga: '10', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '12', repeticoes: '8', rir: null, concluida: true },
    { numero: 3, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
  const serie = preenchimentoDaSerie(linhas, 3, linhas[2]);
  assert.equal(serie.carga, '12');
  assert.equal(serie.repeticoes, '8');
  assert.equal(serie.concluida, false);
  const incompleta = linhasSupino();
  const semAnteriorConcluida = preenchimentoDaSerie(incompleta, 3, incompleta[2]);
  assert.equal(semAnteriorConcluida.carga, '');
  assert.equal(semAnteriorConcluida.repeticoes, '');
});

test('alterar um valor herdado preserva a edição sem concluir a série', () => {
  const linhas = linhasSupino();
  let carga = aoFocarCampo({ valor: '10', origem: 'herdada', herdado: '10' });
  carga = aoEditarCampo(carga, '12');
  let repeticoes = aoFocarCampo({ valor: '10', origem: 'herdada', herdado: '10' });
  repeticoes = aoEditarCampo(repeticoes, '8');
  const rascunho = rascunhoManual(linhas, 2, carga.valor, repeticoes.valor);
  assert.deepEqual(rascunho, { carga: '12', repeticoes: '8', concluida: false });
  const salva = { numero: 2, carga: '12', repeticoes: '8', rir: null, concluida: false };
  const exibida = preenchimentoDaSerie(linhas, 2, salva);
  assert.equal(exibida.carga, '12');
  assert.equal(exibida.repeticoes, '8');
  assert.equal(exibida.concluida, false);
  assert.equal(exibida.origemCarga, 'gravada');
  assert.equal(aoFocarCampo({ valor: exibida.carga, origem: exibida.origemCarga }).valor, '12');
  const parcial = preenchimentoDaSerie(linhas, 2, {
    numero: 2,
    carga: '12',
    repeticoes: '10',
    rir: null,
    concluida: false,
  });
  assert.equal(parcial.origemCarga, 'gravada');
  assert.equal(parcial.origemRepeticoes, 'herdada');
  assert.equal(
    aoFocarCampo({ valor: parcial.repeticoes, origem: parcial.origemRepeticoes, herdado: '10' }).valor,
    '',
  );
});

test('clicar em campo herdado limpa só esse valor e não mexe em valor digitado', () => {
  const herdado = aoFocarCampo({ valor: '10', origem: 'herdada', herdado: '10' });
  assert.equal(herdado.valor, '');
  assert.equal(herdado.origem, 'limpa');
  const manual = aoFocarCampo({ valor: '12', origem: 'manual', herdado: '10' });
  assert.equal(manual.valor, '12');
  assert.equal(manual.origem, 'manual');
  const gravado = aoFocarCampo({ valor: '12', origem: 'gravada', herdado: '10' });
  assert.equal(gravado.valor, '12');
});

test('sair do campo herdado sem digitar restaura o valor', () => {
  const limpo = aoFocarCampo({ valor: '10', origem: 'herdada', herdado: '10' });
  const restaurado = aoSairCampo(limpo);
  assert.equal(restaurado.valor, '10');
  assert.equal(restaurado.origem, 'herdada');
  const digitado = aoSairCampo(aoEditarCampo(limpo, '12'));
  assert.equal(digitado.valor, '12');
  assert.equal(digitado.origem, 'manual');
});

test('exercícios diferentes não trocam valores entre si', () => {
  const supino = linhasSupino();
  const remada = [
    { numero: 1, carga: '', repeticoes: '', rir: null, concluida: false },
    { numero: 2, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
  assert.equal(preenchimentoDaSerie(supino, 2, supino[1]).carga, '10');
  assert.equal(preenchimentoDaSerie(remada, 1, remada[0]).carga, '');
  assert.equal(preenchimentoDaSerie(remada, 2, remada[1]).carga, '');
  assert.equal(preenchimentoDaSerie(remada, 1, remada[0]).repeticoes, '');
});

test('atualizar a página reconstrói a herança e preserva séries concluídas', () => {
  const registros = registrosDaExecucao([{ uid: 'supino', series: 3 }], {
    exercicios: [
      {
        uid: 'supino',
        series: [
          { numero: 1, carga: 10, repeticoes: 10, concluida: true },
          { numero: 2, carga: 12, repeticoes: 8, concluida: true },
        ],
      },
    ],
  });
  const serie1 = preenchimentoDaSerie(registros.supino, 1, registros.supino[0]);
  const serie2 = preenchimentoDaSerie(registros.supino, 2, registros.supino[1]);
  const serie3 = preenchimentoDaSerie(registros.supino, 3, registros.supino[2]);
  assert.equal(serie1.concluida, true);
  assert.equal(serie1.carga, '10');
  assert.equal(serie1.origemCarga, 'gravada');
  assert.equal(serie2.concluida, true);
  assert.equal(serie2.carga, '12');
  assert.equal(serie2.repeticoes, '8');
  assert.equal(serie3.concluida, false);
  assert.equal(serie3.carga, '12');
  assert.equal(serie3.repeticoes, '8');
  assert.equal(serie3.origemCarga, 'herdada');
});

test('retomar a sessão devolve a edição manual e não conclui a série seguinte', () => {
  const registros = registrosDaExecucao(
    [
      { uid: 'supino', series: 3 },
      { uid: 'remada', series: 2 },
    ],
    {
      status: 'em_andamento',
      exercicios: [
        {
          uid: 'supino',
          series: [
            { numero: 1, carga: 10, repeticoes: 10, concluida: true },
            { numero: 2, carga: 12, repeticoes: 8, concluida: false },
          ],
        },
      ],
    },
  );
  const serie2 = preenchimentoDaSerie(registros.supino, 2, registros.supino[1]);
  assert.equal(serie2.carga, '12');
  assert.equal(serie2.repeticoes, '8');
  assert.equal(serie2.concluida, false);
  assert.equal(serie2.origemCarga, 'gravada');
  assert.equal(gravacaoDaSerie(registros.supino, 2, '12', '8', registros.supino[1]), null);
  const remada = preenchimentoDaSerie(registros.remada, 1, registros.remada[0]);
  assert.equal(remada.carga, '');
  assert.equal(remada.concluida, false);
});

test('herdar valores não grava a série como concluída', () => {
  const registros = {
    supino: linhasSupino(),
  };
  const payload = montarPayload(registros);
  assert.equal(payload.invalido, false);
  assert.deepEqual(payload.exercicios[0].series, [
    { numero: 1, carga: 10, repeticoes: 10, rir: null, concluida: true },
  ]);
  const rascunho = rascunhoManual(registros.supino, 2, '12', '8');
  assert.equal(rascunho.concluida, false);
  registros.supino[1] = { numero: 2, ...rascunho, rir: null };
  const comEdicao = montarPayload(registros);
  assert.equal(comEdicao.exercicios[0].series[1].concluida, false);
  assert.equal(comEdicao.exercicios[0].series[1].carga, 12);
  assert.equal(comEdicao.exercicios[0].series[1].repeticoes, 8);
});

test('série concluída com a mesma carga da anterior continua gravada', () => {
  const linhas = [
    { numero: 1, carga: '10', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '10', repeticoes: '10', rir: null, concluida: true },
  ];
  const serie = preenchimentoDaSerie(linhas, 2, linhas[1]);
  assert.equal(serie.origemCarga, 'gravada');
  assert.equal(serie.origemRepeticoes, 'gravada');
  assert.equal(aoFocarCampo({ valor: serie.carga, origem: serie.origemCarga, herdado: '10' }).valor, '10');
});

test('série concluída não é substituída pela herança nem limpa no clique', () => {
  const linhas = [
    { numero: 1, carga: '10', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '12', repeticoes: '8', rir: null, concluida: true },
  ];
  const serie = preenchimentoDaSerie(linhas, 2, linhas[1]);
  assert.equal(serie.carga, '12');
  assert.equal(serie.repeticoes, '8');
  assert.equal(serie.origemCarga, 'gravada');
  assert.equal(aoFocarCampo({ valor: serie.carga, origem: serie.origemCarga, herdado: '10' }).valor, '12');
  assert.equal(gravacaoDaSerie(linhas, 2, '99', '1', linhas[1]), null);
});

test('aquecimento e séries principais não misturam registros', () => {
  const trabalho = [
    { numero: 1, carga: '10', repeticoes: '10', rir: null, concluida: true },
    { numero: 2, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
  const aquecimento = preenchimentoDoAquecimento({ carga: 5, repeticoes: 15, concluida: true });
  const primeira = preenchimentoDaSerie(
    [{ numero: 1, carga: '', repeticoes: '', rir: null, concluida: false }],
    1,
    { numero: 1, carga: '', repeticoes: '', rir: null, concluida: false },
  );
  const segunda = preenchimentoDaSerie(trabalho, 2, trabalho[1]);
  assert.equal(aquecimento.carga, '5');
  assert.equal(aquecimento.repeticoes, '15');
  assert.equal(aquecimento.herdada, null);
  assert.equal(primeira.carga, '');
  assert.equal(primeira.repeticoes, '');
  assert.equal(segunda.carga, '10');
  assert.equal(segunda.repeticoes, '10');
  assert.notEqual(segunda.carga, aquecimento.carga);
  const pendente = preenchimentoDoAquecimento(null);
  assert.equal(pendente.carga, '');
  assert.equal(pendente.origemCarga, 'vazia');
  assert.equal(pendente.concluida, false);
});

test('carga zero da série anterior também é herdada', () => {
  const linhas = [
    { numero: 1, carga: '0', repeticoes: '12', rir: null, concluida: true },
    { numero: 2, carga: '', repeticoes: '', rir: null, concluida: false },
  ];
  const serie = preenchimentoDaSerie(linhas, 2, linhas[1]);
  assert.equal(serie.carga, '0');
  assert.equal(serie.repeticoes, '12');
  assert.equal(serie.origemCarga, 'herdada');
  assert.equal(rascunhoManual(linhas, 2, '0', '12'), null);
});

test('voltar ao valor herdado remove o rascunho sem concluir a série', () => {
  const linhas = linhasSupino();
  linhas[1] = { numero: 2, carga: '12', repeticoes: '8', rir: null, concluida: false };
  const gravacao = gravacaoDaSerie(linhas, 2, '10', '10', linhas[1]);
  assert.deepEqual(gravacao, { carga: '', repeticoes: '', concluida: false });
  const registros = { supino: linhas.map((linha) => ({ ...linha })) };
  registros.supino[1] = { ...registros.supino[1], ...gravacao };
  const payload = montarPayload(registros, ['supino']);
  assert.deepEqual(payload.exercicios[0].series, [
    { numero: 1, carga: 10, repeticoes: 10, rir: null, concluida: true },
  ]);
});
