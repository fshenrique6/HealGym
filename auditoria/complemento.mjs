const BASE = 'http://127.0.0.1:5099';
const SENHA = 'Auditoria1';

async function chamar(token, metodo, caminho, corpo) {
  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const json = await resposta.json().catch(() => null);
  return { status: resposta.status, json };
}

async function usuario(email) {
  const registro = await chamar(null, 'POST', '/api/auth/register', {
    name: 'Auditoria Extra',
    email,
    password: SENHA,
    confirmPassword: SENHA,
  });
  const token = registro.json.token;
  await chamar(token, 'POST', '/api/users/profile-setup', {
    gender: 'feminino',
    height: 165,
    weight: 62,
    bodyType: 'ectomorfo',
    age: 28,
    trainingGoal: 'hipertrofia',
    trainingExperience: 'nunca',
    recentFrequency: 'nenhuma',
    availableDays: 3,
    preferredSessionMinutes: 45,
  });
  return token;
}

function corpo(perfil) {
  return {
    perfil,
    preferencias: {
      equipamentos: ['barra', 'halteres', 'banco', 'maquina', 'polia', 'barra_fixa'],
      preferenciaEquipamento: 'indiferente',
      evitar: [],
      limitacoes: [],
    },
  };
}

const email = `auditoria.extra.${Date.now()}@example.com`;
const token = await usuario(email);
const dados = {
  trainingGoal: 'hipertrofia',
  trainingExperience: 'nunca',
  recentFrequency: 'nenhuma',
  availableDays: 3,
  preferredSessionMinutes: 45,
};
const previa = await chamar(token, 'POST', '/api/rotina/previa', corpo(dados));
const salva = await chamar(token, 'POST', '/api/rotina', {
  ...corpo(dados),
  assinaturaPrevia: previa.json.data.assinatura,
  baseVersao: null,
});
const codigo = previa.json.data.sessoes[0].codigo;
const inicio = await chamar(token, 'POST', `/api/rotina/sessoes/${codigo}/iniciar`);
const treinoId = inicio.json.data.treinoId;
const ficha = await chamar(token, 'GET', `/api/workouts/${treinoId}`);
const exercicio = ficha.json.data.exercicios[0];
await chamar(token, 'POST', `/api/workouts/${treinoId}/execucao/controle`, { acao: 'iniciar' });
await chamar(token, 'PUT', `/api/workouts/${treinoId}/execucao`, {
  exercicios: [{ uid: exercicio.uid, series: [{ numero: 1, carga: 12, repeticoes: 12, rir: 3, concluida: true }] }],
});
await chamar(token, 'PATCH', `/api/workouts/${treinoId}/complete`, { duracaoRealSegundos: 1500 });
const progresso = await chamar(token, 'GET', `/api/workouts/progresso?exercicios=${encodeURIComponent(exercicio.exercicioId)}`);
const sessoes = progresso.json?.data?.[exercicio.exercicioId]?.sessoes || [];
const proxima = (await chamar(token, 'GET', '/api/rotina')).json.data.estado.proxima;
const segundo = await chamar(token, 'POST', `/api/rotina/sessoes/${proxima}/iniciar`);
const legado = await chamar(token, 'POST', '/api/workouts/generate', { grupamento: 'COSTAS', tempoDisponivel: 40 });
const legadoId = legado.json?.data?._id;
const legadoExec = await chamar(token, 'POST', `/api/workouts/${legadoId}/execucao/controle`, { acao: 'iniciar' });

const avancado = {
  trainingGoal: 'hipertrofia',
  trainingExperience: 'mais_de_5_anos',
  recentFrequency: 'semanal_5_mais',
  availableDays: 6,
  preferredSessionMinutes: 60,
};
const previa60 = await chamar(token, 'POST', '/api/rotina/previa', corpo(avancado));
const previa120 = await chamar(token, 'POST', '/api/rotina/previa', corpo({ ...avancado, preferredSessionMinutes: 120 }));
const ids = (proposta) =>
  (proposta?.sessoes || [])
    .map((sessao) => `${sessao.codigo}:${sessao.duracaoEstimadaMinutos}:${(sessao.exercicios || []).map((item) => item.exercicioId).join(',')}`)
    .join('|');
const curto = {
  ...avancado,
  preferredSessionMinutes: 30,
};
const previa30 = await chamar(token, 'POST', '/api/rotina/previa', corpo(curto));
const panturrilha = (previa30.json?.data?.volume || []).find((item) => item.codigo === 'panturrilhas');
const salvar30 = await chamar(token, 'POST', '/api/rotina', {
  ...corpo(curto),
  assinaturaPrevia: previa30.json?.data?.assinatura,
  baseVersao: (await chamar(token, 'GET', '/api/rotina')).json.data.rotina.versao,
  confirmarSubstituicao: true,
});
const agenda = await chamar(token, 'POST', '/api/rotina/previa', {
  ...corpo(dados),
  agenda: { modo: 'calendario', dias: [1, 2, 3] },
});

console.log(JSON.stringify({
  progressoStatus: progresso.status,
  sessoesDeProgresso: sessoes.length,
  cargaRegistrada: sessoes[0]?.series?.[0]?.carga ?? sessoes[0]?.melhorCarga ?? null,
  estruturaIniciante: previa.json.data.estrategia.codigo,
  avisoAoTreinarEmSeguida: segundo.json?.data?.avisoRecuperacao || null,
  legadoStatus: legado.status,
  legadoExecucaoStatus: legadoExec.status,
  legadoMensagem: legadoExec.json?.message || null,
  minutos60igual120: ids(previa60.json?.data) === ids(previa120.json?.data),
  duracao60: (previa60.json?.data?.sessoes || []).map((item) => item.duracaoEstimadaMinutos),
  duracao120: (previa120.json?.data?.sessoes || []).map((item) => item.duracaoEstimadaMinutos),
  panturrilhas30: panturrilha,
  salvar30Status: salvar30.status,
  salvar30Mensagem: salvar30.json?.message || null,
  avisosTresDiasSeguidos: agenda.json?.data?.avisosAgenda || agenda.json?.message || null,
}, null, 2));
