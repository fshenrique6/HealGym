export function serieRealizada(serie) {
  return Boolean(serie && serie.concluida === true);
}

export function exercicioIniciado(entrada) {
  if (!entrada || typeof entrada !== 'object') return false;
  const series = Array.isArray(entrada.series) ? entrada.series : [];
  if (series.some(serieRealizada)) return true;
  return serieRealizada(entrada.aquecimento);
}

export function treinoEncerrado(treino, execucao) {
  return Boolean(treino?.realizado) || execucao?.status === 'concluida';
}

export function lerSubstituicoes(resposta) {
  if (!resposta || !Array.isArray(resposta.data)) {
    return { estado: 'erro', porUid: {} };
  }
  const porUid = {};
  resposta.data.forEach((item) => {
    if (!item || typeof item.uid !== 'string') return;
    if (!Array.isArray(item.opcoes)) {
      porUid[item.uid] = { estado: 'erro', opcoes: [], iniciado: item.iniciado === true };
      return;
    }
    porUid[item.uid] = {
      estado: 'pronto',
      opcoes: item.opcoes,
      iniciado: item.iniciado === true,
    };
  });
  return { estado: 'pronto', porUid };
}

export function podeTrocarExercicio({ editavel, iniciado, consulta }) {
  if (!editavel || iniciado) return false;
  if (!consulta || consulta.estado !== 'pronto') return false;
  return consulta.opcoes.length > 0;
}

export function falhaAoConsultar(consulta) {
  return Boolean(consulta && consulta.estado === 'erro');
}

export function estadoTrocaPrevia(exercicio, ajuste) {
  if (ajuste === 'tem' || ajuste === 'sem' || ajuste === 'erro') return ajuste;
  if (exercicio?.substituicaoConsulta === 'erro') return 'erro';
  if (exercicio?.temSubstituicao === true) return 'tem';
  return 'sem';
}

export function classificarRespostaAlternativas(resposta) {
  if (!resposta || !Array.isArray(resposta.data)) return 'erro';
  return resposta.data.length > 0 ? 'tem' : 'sem';
}
