import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:5099';
const SENHA = 'Auditoria1';
const resultados = [];

function registrar(nome, ok, detalhe) {
  resultados.push({ nome, ok, detalhe });
  const marca = ok ? 'OK' : 'FALHOU';
  console.log(`${marca} ${nome} — ${detalhe}`);
}

async function chamar(token, metodo, caminho, corpo) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = { bruto: texto.slice(0, 300) };
  }
  return { status: resposta.status, json };
}

function equipamentos() {
  return ['barra', 'halteres', 'banco', 'maquina', 'polia', 'barra_fixa'];
}

function perfil(extra = {}) {
  return {
    trainingGoal: 'hipertrofia',
    trainingExperience: 'de_1_a_2_anos',
    recentFrequency: 'semanal_3_4',
    availableDays: 4,
    preferredSessionMinutes: 60,
    ...extra,
  };
}

function corpo(dados, extra = {}) {
  return {
    perfil: dados,
    preferencias: {
      equipamentos: equipamentos(),
      preferenciaEquipamento: 'indiferente',
      evitar: [],
      limitacoes: [],
    },
    ...extra,
  };
}

async function registrarUsuario(email, nome) {
  const resposta = await chamar(null, 'POST', '/api/auth/register', {
    name: nome,
    email,
    password: SENHA,
    confirmPassword: SENHA,
  });
  if (resposta.status !== 201 || !resposta.json?.token) {
    throw new Error(`registro ${email} status ${resposta.status}`);
  }
  const token = resposta.json.token;
  const perfilResposta = await chamar(token, 'POST', '/api/users/profile-setup', {
    gender: 'masculino',
    height: 178,
    weight: 78,
    bodyType: 'mesomorfo',
    age: 32,
    ...perfil(),
  });
  if (perfilResposta.status !== 200) {
    throw new Error(`perfil status ${perfilResposta.status}`);
  }
  return { token, user: perfilResposta.json.user };
}

function mongo(evalJs) {
  const saida = execFileSync(
    'docker',
    ['exec', 'healgym-mongo-teste', 'mongosh', 'healgym_teste_auditoria', '--quiet', '--eval', evalJs],
    { encoding: 'utf8' },
  );
  return saida.trim();
}

const stamp = Date.now();
const emailA = `auditoria.a.${stamp}@example.com`;
const emailB = `auditoria.b.${stamp}@example.com`;
const emailC = `auditoria.c.${stamp}@example.com`;

const saude = await chamar(null, 'GET', '/api/health');
registrar('saude', saude.status === 200, `HTTP ${saude.status}`);

const semToken = await chamar(null, 'GET', '/api/rotina');
registrar('rotina sem autenticacao', semToken.status === 401 || semToken.status === 403, `HTTP ${semToken.status}`);

const a = await registrarUsuario(emailA, 'Auditoria A');
const b = await registrarUsuario(emailB, 'Auditoria B');
registrar('perfil de treino salvo', a.user?.profileSetupCompleted === true, 'setup concluído');

const previaInvalida = await chamar(a.token, 'POST', '/api/rotina/previa', {});
registrar('previa sem perfil', previaInvalida.status === 400, `HTTP ${previaInvalida.status}`);

const seteDias = await chamar(a.token, 'POST', '/api/rotina/previa', corpo(perfil({ availableDays: 7 })));
registrar('7 dias recusado', seteDias.status === 400, `HTTP ${seteDias.status} ${seteDias.json?.message || ''}`);

const emagrecer = await chamar(
  a.token,
  'POST',
  '/api/rotina/previa',
  corpo(perfil({ trainingGoal: 'emagrecimento' })),
);
registrar(
  'emagrecimento recusado',
  emagrecer.status === 400,
  `HTTP ${emagrecer.status} ${emagrecer.json?.message || ''}`,
);

const casa = await chamar(a.token, 'POST', '/api/rotina/previa', {
  perfil: perfil(),
  preferencias: { equipamentos: [], limitacoes: [], evitar: [] },
});
registrar('peso corporal sozinho recusado', casa.status === 400, `HTTP ${casa.status} ${casa.json?.message || ''}`);

const previa = await chamar(a.token, 'POST', '/api/rotina/previa', corpo(perfil()));
const sessoes = previa.json?.data?.sessoes || [];
const assinatura = previa.json?.data?.assinatura;
registrar(
  'previa',
  previa.status === 200 && sessoes.length >= 1 && typeof assinatura === 'string',
  `HTTP ${previa.status} sessoes=${sessoes.length} estrategia=${previa.json?.data?.estrategia?.codigo}`,
);

const salvarSemAssinatura = await chamar(a.token, 'POST', '/api/rotina', corpo(perfil()));
registrar('salvar sem assinatura', salvarSemAssinatura.status === 400, `HTTP ${salvarSemAssinatura.status}`);

const salvarErrada = await chamar(
  a.token,
  'POST',
  '/api/rotina',
  corpo(perfil(), { assinaturaPrevia: 'a'.repeat(64) }),
);
registrar('salvar assinatura trocada', salvarErrada.status === 409, `HTTP ${salvarErrada.status}`);

const salva = await chamar(
  a.token,
  'POST',
  '/api/rotina',
  corpo(perfil(), { assinaturaPrevia: assinatura, baseVersao: previa.json?.data?.baseVersao ?? null }),
);
const rotinaId = salva.json?.data?.rotina?._id;
registrar(
  'salvar rotina',
  salva.status === 201 && salva.json?.data?.criada === true && rotinaId,
  `HTTP ${salva.status} criada=${salva.json?.data?.criada} id=${rotinaId}`,
);

const salvaDeNovo = await chamar(
  a.token,
  'POST',
  '/api/rotina',
  corpo(perfil(), { assinaturaPrevia: assinatura, baseVersao: salva.json?.data?.rotina?.versao }),
);
registrar(
  'salvar de novo e idempotente',
  salvaDeNovo.status === 200 && salvaDeNovo.json?.data?.criada === false,
  `HTTP ${salvaDeNovo.status} criada=${salvaDeNovo.json?.data?.criada}`,
);

const consulta = await chamar(a.token, 'GET', '/api/rotina');
registrar(
  'consultar rotina',
  consulta.status === 200 && consulta.json?.data?.rotina?._id === rotinaId,
  `HTTP ${consulta.status} proxima=${consulta.json?.data?.estado?.proxima}`,
);

const outraRotina = await chamar(b.token, 'GET', '/api/rotina');
registrar(
  'rotina de outro usuario isolada',
  outraRotina.status === 200 && !outraRotina.json?.data?.rotina,
  `HTTP ${outraRotina.status} temRotina=${Boolean(outraRotina.json?.data?.rotina)}`,
);

const codigoA = consulta.json?.data?.estado?.proxima;
const codigoBloqueado = (consulta.json?.data?.rotina?.sessoes || []).map((item) => item.codigo).find((codigo) => codigo !== codigoA);
const foraDeOrdem = await chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoBloqueado}/iniciar`);
registrar('iniciar sessao fora de ordem', foraDeOrdem.status === 409, `HTTP ${foraDeOrdem.status}`);

const inicio = await chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoA}/iniciar`);
const treinoId = inicio.json?.data?.treinoId;
registrar('iniciar sessao', inicio.status === 201 && treinoId, `HTTP ${inicio.status} id=${treinoId}`);

const inicioRepetido = await chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoA}/iniciar`);
registrar(
  'iniciar a mesma sessao de novo',
  inicioRepetido.status === 200 && inicioRepetido.json?.data?.criado === false && inicioRepetido.json?.data?.treinoId === treinoId,
  `HTTP ${inicioRepetido.status} criado=${inicioRepetido.json?.data?.criado} mesmoId=${inicioRepetido.json?.data?.treinoId === treinoId}`,
);

const paralelos = await Promise.all([
  chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoA}/iniciar`),
  chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoA}/iniciar`),
]);
const idsParalelos = new Set(paralelos.map((item) => item.json?.data?.treinoId));
registrar(
  'repetir inicio em paralelo',
  paralelos.every((item) => item.status === 200 || item.status === 201) && idsParalelos.size === 1,
  `HTTP ${paralelos.map((item) => item.status).join(',')} ids=${idsParalelos.size}`,
);

const ficha = await chamar(a.token, 'GET', `/api/workouts/${treinoId}`);
const exercicios = ficha.json?.data?.exercicios || [];
const primeiro = exercicios[0];
registrar(
  'abrir ficha',
  ficha.status === 200 && primeiro?.uid && ficha.json?.data?.execucaoPermitida === true,
  `HTTP ${ficha.status} exercicios=${exercicios.length} permitido=${ficha.json?.data?.execucaoPermitida}`,
);

const alheio = await chamar(b.token, 'GET', `/api/workouts/${treinoId}`);
registrar('ler treino de outro usuario', alheio.status === 404, `HTTP ${alheio.status}`);

const idInexistente = await chamar(a.token, 'GET', '/api/workouts/000000000000000000000000');
const idInvalido = await chamar(a.token, 'GET', '/api/workouts/nao-e-um-id');
registrar(
  'ids inexistente e invalido',
  idInexistente.status === 404 && idInvalido.status === 404,
  `inexistente=${idInexistente.status} invalido=${idInvalido.status}`,
);

const controle = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/execucao/controle`, { acao: 'iniciar' });
registrar(
  'comecar execucao',
  controle.status === 200 && controle.json?.data?.status === 'em_andamento',
  `HTTP ${controle.status} status=${controle.json?.data?.status} aplicado=${controle.json?.aplicado}`,
);

const controleDeNovo = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/execucao/controle`, { acao: 'iniciar' });
registrar(
  'comecar a mesma execucao de novo',
  controleDeNovo.status === 200 && controleDeNovo.json?.aplicado === false && controleDeNovo.json?.data?.status === 'em_andamento',
  `HTTP ${controleDeNovo.status} aplicado=${controleDeNovo.json?.aplicado}`,
);

const registro = await chamar(a.token, 'PUT', `/api/workouts/${treinoId}/execucao`, {
  exercicios: [
    {
      uid: primeiro.uid,
      series: [{ numero: 1, carga: 22.5, repeticoes: 10, rir: 2, concluida: true }],
    },
  ],
});
const serieSalva = registro.json?.data?.exercicios?.find((item) => item.uid === primeiro.uid)?.series?.[0];
registrar(
  'registrar serie',
  registro.status === 200 && serieSalva?.concluida === true && serieSalva?.carga === 22.5 && serieSalva?.repeticoes === 10,
  `HTTP ${registro.status} carga=${serieSalva?.carga} reps=${serieSalva?.repeticoes}`,
);

const registroRuim = await chamar(a.token, 'PUT', `/api/workouts/${treinoId}/execucao`, {
  exercicios: [{ uid: 'nao-existe', series: [] }],
});
const registroDuplicado = await chamar(a.token, 'PUT', `/api/workouts/${treinoId}/execucao`, {
  exercicios: [
    { uid: primeiro.uid, series: [{ numero: 1, carga: 22.5, repeticoes: 10, concluida: true }] },
    { uid: primeiro.uid, series: [{ numero: 1, carga: 30, repeticoes: 8, concluida: true }] },
  ],
});
registrar(
  'registro invalido e duplicado',
  registroRuim.status === 400 && registroDuplicado.status === 400,
  `alheio=${registroRuim.status} duplicado=${registroDuplicado.status}`,
);

const pausa = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/execucao/controle`, {
  acao: 'pausar',
  vistoEm: controle.json?.data?.retomadoEm,
});
registrar('pausar', pausa.status === 200 && pausa.json?.data?.status === 'pausado', `HTTP ${pausa.status} status=${pausa.json?.data?.status}`);

const retomada = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/execucao/controle`, { acao: 'retomar' });
const depoisDaPausa = await chamar(a.token, 'GET', `/api/workouts/${treinoId}/execucao`);
const serieMantida = depoisDaPausa.json?.data?.exercicios?.find((item) => item.uid === primeiro.uid)?.series?.[0];
registrar(
  'retomar e manter a serie',
  retomada.status === 200 && retomada.json?.data?.status === 'em_andamento' && serieMantida?.repeticoes === 10,
  `HTTP ${retomada.status} reps=${serieMantida?.repeticoes}`,
);

const alternativas = await chamar(a.token, 'GET', `/api/workouts/${treinoId}/exercicios/${encodeURIComponent(primeiro.uid)}/alternativas`);
const substituto = (alternativas.json?.data || []).find((item) => item.exercicioId && item.exercicioId !== primeiro.exercicioId);
registrar(
  'alternativas de troca',
  alternativas.status === 200,
  `HTTP ${alternativas.status} opcoes=${(alternativas.json?.data || []).length} seriesFeitas=${alternativas.json?.temSeriesConcluidas}`,
);

if (substituto) {
  const trocaSemConfirmar = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/exercicios/${encodeURIComponent(primeiro.uid)}/trocar`, {
    exercicioId: substituto.exercicioId,
  });
  registrar(
    'troca com serie feita pede confirmacao',
    trocaSemConfirmar.status === 409 && trocaSemConfirmar.json?.requerConfirmacao === true,
    `HTTP ${trocaSemConfirmar.status}`,
  );
  const troca = await chamar(a.token, 'POST', `/api/workouts/${treinoId}/exercicios/${encodeURIComponent(primeiro.uid)}/trocar`, {
    exercicioId: substituto.exercicioId,
    confirmar: true,
  });
  const novoExercicio = (troca.json?.data?.exercicios || [])[0];
  const historicoTroca = depoisDaPausa && troca.status === 200;
  const execucaoDepois = await chamar(a.token, 'GET', `/api/workouts/${treinoId}/execucao`);
  const serieAindaLa = (execucaoDepois.json?.data?.exercicios || []).some((item) => item.series?.some((serie) => serie.repeticoes === 10));
  registrar(
    'substituir exercicio e preservar registro',
    historicoTroca && novoExercicio?.exercicioId === substituto.exercicioId && serieAindaLa,
    `HTTP ${troca.status} novo=${novoExercicio?.exercicioId} seriePreservada=${serieAindaLa}`,
  );
} else {
  registrar('substituir exercicio e preservar registro', false, 'não havia alternativa diferente');
}

const conclusao = await chamar(a.token, 'PATCH', `/api/workouts/${treinoId}/complete`, { duracaoRealSegundos: 1800 });
const quando = conclusao.json?.data?.dataRealizacao;
registrar(
  'finalizar treino',
  conclusao.status === 200 && conclusao.json?.data?.realizado === true && quando,
  `HTTP ${conclusao.status} realizado=${conclusao.json?.data?.realizado}`,
);

const concluirDeNovo = await chamar(a.token, 'PATCH', `/api/workouts/${treinoId}/complete`, { duracaoRealSegundos: 10 });
registrar(
  'finalizar treino ja concluido',
  concluirDeNovo.status === 200 && concluirDeNovo.json?.data?.dataRealizacao === quando,
  `HTTP ${concluirDeNovo.status} dataIgual=${concluirDeNovo.json?.data?.dataRealizacao === quando}`,
);

const registroDepois = await chamar(a.token, 'PUT', `/api/workouts/${treinoId}/execucao`, {
  exercicios: [{ uid: primeiro.uid, series: [{ numero: 2, carga: 30, repeticoes: 8, concluida: true }] }],
});
registrar('registrar serie em treino concluido', registroDepois.status === 409, `HTTP ${registroDepois.status}`);

const lista = await chamar(a.token, 'GET', '/api/workouts/my-workouts');
const naLista = (lista.json?.data || []).find((item) => item._id === treinoId);
registrar(
  'historico e estado',
  lista.status === 200 && naLista?.realizado === true && naLista?.estadoExecucao === 'concluido',
  `HTTP ${lista.status} estado=${naLista?.estadoExecucao}`,
);

const agora = new Date();
const inicioMes = new Date(agora.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
const fimMes = new Date(agora.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();
const calendario = await chamar(
  a.token,
  'GET',
  `/api/workouts/my-workouts?de=${encodeURIComponent(inicioMes)}&ate=${encodeURIComponent(fimMes)}`,
);
const noCalendario = (calendario.json?.data || []).some((item) => item._id === treinoId);
registrar('calendario do periodo', calendario.status === 200 && noCalendario, `HTTP ${calendario.status} presente=${noCalendario}`);

const progresso = await chamar(
  a.token,
  'GET',
  `/api/workouts/progresso?exercicios=${encodeURIComponent(primeiro.exercicioId)}&excluir=${treinoId}`,
);
registrar('progresso do exercicio', progresso.status === 200, `HTTP ${progresso.status}`);

const painel = await chamar(a.token, 'GET', '/api/rotina');
registrar(
  'rotina avanca para a proxima sessao',
  painel.status === 200 && painel.json?.data?.estado?.proxima && painel.json?.data?.estado?.proxima !== codigoA && painel.json?.data?.estado?.concluidasNoCiclo >= 1,
  `proxima=${painel.json?.data?.estado?.proxima} concluidas=${painel.json?.data?.estado?.concluidasNoCiclo}`,
);

const dias = painel.json?.data?.rotina?.agenda?.sugeridos || painel.json?.data?.agenda?.sugeridos;
const agenda = await chamar(a.token, 'PATCH', '/api/rotina/agenda', {
  revisao: painel.json?.data?.rotina?.revisao,
  agenda: { modo: 'calendario', dias },
});
registrar(
  'alterar agenda',
  agenda.status === 200 && agenda.json?.data?.rotina?.agenda?.modo === 'calendario',
  `HTTP ${agenda.status} modo=${agenda.json?.data?.rotina?.agenda?.modo} dias=${JSON.stringify(agenda.json?.data?.rotina?.agenda?.dias)}`,
);

const agendaRuim = await chamar(a.token, 'PATCH', '/api/rotina/agenda', {
  revisao: agenda.json?.data?.rotina?.revisao,
  agenda: { modo: 'calendario', dias: [1] },
});
registrar('agenda incompleta recusada', agendaRuim.status === 400, `HTTP ${agendaRuim.status}`);

const codigoB = painel.json?.data?.estado?.proxima;
const segundo = await chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoB}/iniciar`);
const segundoId = segundo.json?.data?.treinoId;
registrar(
  'iniciar proxima sessao no mesmo dia',
  segundo.status === 201 || segundo.status === 200,
  `HTTP ${segundo.status} aviso=${Boolean(segundo.json?.data?.avisoRecuperacao)} id=${segundoId}`,
);

const terceiroCodigo = (painel.json?.data?.rotina?.sessoes || []).map((item) => item.codigo).find((codigo) => codigo !== codigoA && codigo !== codigoB);
const terceiroBloqueado = await chamar(a.token, 'POST', `/api/rotina/sessoes/${terceiroCodigo}/iniciar`);
registrar('nao inicia a sessao seguinte com outra aberta', terceiroBloqueado.status === 409, `HTTP ${terceiroBloqueado.status}`);

const apagarAndamento = await chamar(a.token, 'DELETE', `/api/workouts/${segundoId}`);
const sumiu = await chamar(a.token, 'GET', `/api/workouts/${segundoId}`);
const execucaoSumiu = await chamar(a.token, 'GET', `/api/workouts/${segundoId}/execucao`);
registrar(
  'excluir treino em andamento',
  apagarAndamento.status === 200 && sumiu.status === 404,
  `HTTP ${apagarAndamento.status} depois=${sumiu.status} execucao=${execucaoSumiu.status}`,
);

const apagarConcluido = await chamar(a.token, 'DELETE', `/api/workouts/${treinoId}`);
const concluidoAinda = await chamar(a.token, 'GET', `/api/workouts/${treinoId}`);
registrar(
  'excluir treino concluido da rotina',
  apagarConcluido.status === 409 && concluidoAinda.status === 200 && concluidoAinda.json?.data?.realizado === true,
  `HTTP ${apagarConcluido.status} aindaExiste=${concluidoAinda.status}`,
);

const apagarAlheio = await chamar(b.token, 'DELETE', `/api/workouts/${treinoId}`);
registrar('excluir treino de outro usuario', apagarAlheio.status === 404, `HTTP ${apagarAlheio.status}`);

const reaberto = await chamar(a.token, 'POST', `/api/rotina/sessoes/${codigoB}/iniciar`);
registrar(
  'gerar de novo a sessao excluida',
  (reaberto.status === 201 || reaberto.status === 200) && reaberto.json?.data?.treinoId && reaberto.json?.data?.treinoId !== segundoId,
  `HTTP ${reaberto.status} novo=${reaberto.json?.data?.treinoId !== segundoId}`,
);

const previaForca = await chamar(
  a.token,
  'POST',
  '/api/rotina/previa',
  corpo(perfil({ trainingGoal: 'forca', preferredSessionMinutes: 75 })),
);
const salvarForca = await chamar(
  a.token,
  'POST',
  '/api/rotina',
  corpo(perfil({ trainingGoal: 'forca', preferredSessionMinutes: 75 }), {
    assinaturaPrevia: previaForca.json?.data?.assinatura,
    baseVersao: previaForca.json?.data?.baseVersao,
    confirmarSubstituicao: true,
  }),
);
const historicoDepois = await chamar(a.token, 'GET', '/api/workouts/my-workouts');
const antigoPermanece = (historicoDepois.json?.data || []).some((item) => item._id === treinoId && item.realizado === true);
registrar(
  'nova rotina preserva historico anterior',
  salvarForca.status === 201 && salvarForca.json?.data?.criada === true && antigoPermanece && salvarForca.json?.data?.rotina?.assinatura !== assinatura,
  `HTTP ${salvarForca.status} historico=${antigoPermanece} assinaturaMudou=${salvarForca.json?.data?.rotina?.assinatura !== assinatura}`,
);

const chave = `auditoria${stamp}`.slice(0, 32);
const avulso = await chamar(a.token, 'POST', '/api/workouts/generate', { foco: 'superior', tempoDisponivel: 45, chave });
const avulsoRepetido = await chamar(a.token, 'POST', '/api/workouts/generate', { foco: 'superior', tempoDisponivel: 45, chave });
registrar(
  'treino avulso idempotente',
  avulso.status === 201 && avulsoRepetido.status === 200 && avulso.json?.data?._id === avulsoRepetido.json?.data?._id,
  `HTTP ${avulso.status}/${avulsoRepetido.status} mesmo=${avulso.json?.data?._id === avulsoRepetido.json?.data?._id}`,
);

const focoRuim = await chamar(a.token, 'POST', '/api/workouts/generate', { foco: 'condicionamento', tempoDisponivel: 45 });
registrar('foco inexistente recusado', focoRuim.status === 400, `HTTP ${focoRuim.status}`);

const legado = await chamar(a.token, 'POST', '/api/workouts/generate', { grupamento: 'PEITO', tempoDisponivel: 60 });
registrar('gerador legado ainda responde', legado.status === 201 && !legado.json?.data?.motorVersao, `HTTP ${legado.status} motor=${legado.json?.data?.motorVersao || 'ausente'}`);

const programa = await chamar(a.token, 'POST', '/api/workouts/programa', { tempoDisponivel: 60 });
registrar('programa semanal antigo ainda responde', programa.status === 200 || programa.status === 201, `HTTP ${programa.status}`);

const semRotina = await chamar(null, 'DELETE', '/api/rotina');
registrar('nao existe exclusao da rotina', semRotina.status === 401 || semRotina.status === 404 || semRotina.status === 405, `HTTP ${semRotina.status}`);
const semRotinaAutenticado = await chamar(a.token, 'DELETE', '/api/rotina');
registrar('excluir rotina autenticado', semRotinaAutenticado.status === 404 || semRotinaAutenticado.status === 405, `HTTP ${semRotinaAutenticado.status}`);

const antesLimpar = mongo('print(db.workouts.countDocuments() + "," + db.workout_executions.countDocuments() + "," + db.training_routines.countDocuments({status:"ativa"}))');
const limpar = await chamar(a.token, 'DELETE', '/api/workouts');
const depoisLimpar = mongo('print(db.workouts.countDocuments() + "," + db.workout_executions.countDocuments() + "," + db.training_routines.countDocuments({status:"ativa"}))');
const rotinaDepois = await chamar(a.token, 'GET', '/api/rotina');
registrar(
  'limpar historico apaga treinos e execucoes e mantem a rotina',
  limpar.status === 200 && depoisLimpar.startsWith('0,0,') && rotinaDepois.json?.data?.rotina?._id,
  `HTTP ${limpar.status} antes=${antesLimpar} depois=${depoisLimpar} rotina=${Boolean(rotinaDepois.json?.data?.rotina)}`,
);

const previaFinal = await chamar(a.token, 'POST', '/api/rotina/previa', corpo(perfil({ trainingGoal: 'resistencia' })));
const salvarFinal = await chamar(
  a.token,
  'POST',
  '/api/rotina',
  corpo(perfil({ trainingGoal: 'resistencia' }), {
    assinaturaPrevia: previaFinal.json?.data?.assinatura,
    baseVersao: previaFinal.json?.data?.baseVersao,
  }),
);
registrar(
  'nova programacao depois da limpeza',
  salvarFinal.status === 201 && salvarFinal.json?.data?.criada === true,
  `HTTP ${salvarFinal.status} criada=${salvarFinal.json?.data?.criada}`,
);

const c = await registrarUsuario(emailC, 'Auditoria C');
const previaC = await chamar(c.token, 'POST', '/api/rotina/previa', corpo(perfil()));
const salvaC = await chamar(
  c.token,
  'POST',
  '/api/rotina',
  corpo(perfil(), { assinaturaPrevia: previaC.json?.data?.assinatura, baseVersao: null }),
);
const consultaC = await chamar(c.token, 'GET', '/api/rotina');
const inicioC = await chamar(c.token, 'POST', `/api/rotina/sessoes/${consultaC.json?.data?.estado?.proxima}/iniciar`);
registrar(
  'usuario de interface preparado',
  salvaC.status === 201 && inicioC.json?.data?.treinoId,
  `treino=${inicioC.json?.data?.treinoId}`,
);

const resumo = {
  total: resultados.length,
  aprovados: resultados.filter((item) => item.ok).length,
  reprovados: resultados.filter((item) => !item.ok).length,
  resultados,
};
writeFileSync(new URL('./resultado-http.json', import.meta.url), JSON.stringify(resumo, null, 2));
writeFileSync(
  new URL('./ui-session.json', import.meta.url),
  JSON.stringify({
    token: c.token,
    user: c.user,
    treinoId: inicioC.json?.data?.treinoId,
  }),
);
if (resumo.reprovados) {
  process.exitCode = 1;
}
