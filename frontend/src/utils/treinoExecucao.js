import { musculoPrincipalLegivel } from './detalheExercicio.js';

const ROTULOS_EQUIPAMENTO = {
  banco: 'Banco',
  barra: 'Barra',
  halteres: 'Halteres',
  maquina: 'Máquina',
  polia_alta: 'Polia alta',
  polia_baixa: 'Polia baixa',
  polia_media: 'Polia na altura do peito',
  paralelas: 'Barras paralelas',
  peso_corporal: 'Peso corporal',
};

const ROTULOS_CARGA = {
  barra_total: 'Carga total (barra + anilhas)',
  por_halter: 'Carga de cada halter',
  halter_unico: 'Carga do halter',
  maquina: 'Carga indicada no aparelho',
  polia: 'Carga indicada na polia',
  peso_corporal: 'Peso corporal (carga extra opcional)',
};

const BLOCO_POR_GRUPO = {
  PEITO: 'Peito',
  TRICEPS: 'Tríceps',
  COSTAS: 'Costas',
  BICEPS: 'Bíceps',
  OMBROS: 'Ombros',
  PERNAS: 'Pernas',
  CORE: 'Core',
};

const DIVISOES = { ABC: 'ABC', ABCD: 'ABCD', FULL_BODY: 'Full Body', PROGRAMA: 'Programa semanal' };

export function rotuloDivisao(treino) {
  return DIVISOES[treino?.tipoDivisao] || null;
}

function humanizar(codigo) {
  if (!codigo) return '';
  const texto = String(codigo).replace(/_/g, ' ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function rotuloEquipamento(exercicio) {
  if (exercicio?.equipamentoRotulo) return exercicio.equipamentoRotulo;
  const lista = Array.isArray(exercicio?.equipamento)
    ? exercicio.equipamento
    : exercicio?.equipamento
      ? [exercicio.equipamento]
      : [];
  return lista.map((item) => ROTULOS_EQUIPAMENTO[item] || humanizar(item)).join(', ');
}

export function rotuloCarga(exercicio) {
  if (exercicio?.tipoCargaRotulo) return exercicio.tipoCargaRotulo;
  return ROTULOS_CARGA[exercicio?.tipoCarga] || null;
}

export function porcaoLegivel(exercicio) {
  return musculoPrincipalLegivel(exercicio);
}

export function uidDoExercicio(exercicio, indice) {
  return exercicio?.uid ? String(exercicio.uid) : `idx-${indice}`;
}

export function agruparEmBlocos(exercicios) {
  const blocos = [];
  exercicios.forEach((exercicio, index) => {
    const nome = exercicio.bloco || BLOCO_POR_GRUPO[exercicio.grupo] || 'Exercícios';
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.nome === nome) {
      ultimo.itens.push({ exercicio, index });
    } else {
      blocos.push({ nome, itens: [{ exercicio, index }] });
    }
  });
  return blocos;
}

export function lerCarga(texto) {
  if (texto === null || texto === undefined) return { valor: null, erro: false };
  let limpo = String(texto).trim().replace(/\s/g, '');
  if (!limpo) return { valor: null, erro: false };
  if (limpo.startsWith('-')) return { valor: null, erro: true };
  if (limpo.includes(',') && limpo.includes('.')) limpo = limpo.replace(/\./g, '');
  limpo = limpo.replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(limpo)) return { valor: null, erro: true };
  const valor = Math.round(parseFloat(limpo) * 100) / 100;
  if (valor > 1000) return { valor: null, erro: true };
  return { valor, erro: false };
}

export function lerRepeticoes(texto) {
  if (texto === null || texto === undefined) return { valor: null, erro: false };
  const limpo = String(texto).trim();
  if (!limpo) return { valor: null, erro: false };
  if (!/^\d{1,3}$/.test(limpo)) return { valor: null, erro: true };
  const valor = parseInt(limpo, 10);
  if (valor > 300) return { valor: null, erro: true };
  return { valor, erro: false };
}

export function formatarCarga(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  const numero = Number(valor);
  if (Number.isNaN(numero)) return '';
  return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export function seriesDoRegistro(exercicio, registro) {
  const prescritas = Math.max(1, Number(exercicio?.series) || 1);
  const salvas = Array.isArray(registro?.series) ? registro.series : [];
  const total = Math.min(10, Math.max(prescritas, ...salvas.map((s) => Number(s.numero) || 0)));
  const linhas = [];
  for (let numero = 1; numero <= total; numero += 1) {
    const salva = salvas.find((s) => Number(s.numero) === numero);
    linhas.push({
      numero,
      carga: salva ? formatarCarga(salva.carga) : '',
      repeticoes:
        salva && salva.repeticoes !== null && salva.repeticoes !== undefined
          ? String(salva.repeticoes)
          : '',
      rir: salva && salva.rir !== null && salva.rir !== undefined ? Number(salva.rir) : null,
      concluida: Boolean(salva?.concluida),
    });
  }
  return linhas;
}

export function registrosDaExecucao(exercicios, execucao) {
  const registros = {};
  const entradas = Array.isArray(execucao?.exercicios) ? execucao.exercicios : [];
  exercicios.forEach((exercicio, index) => {
    const uid = uidDoExercicio(exercicio, index);
    const entrada = entradas.find((item) => item.uid === uid);
    registros[uid] = seriesDoRegistro(exercicio, entrada);
  });
  return registros;
}

function linhaTemDados(linha) {
  return Boolean(linha.concluida || linha.carga || linha.repeticoes || linha.rir !== null);
}

export function montarPayload(registros, uidsIncluidos) {
  const exercicios = [];
  const incluir = new Set(uidsIncluidos || []);
  let invalido = false;
  Object.entries(registros).forEach(([uid, linhas]) => {
    if (!linhas.some(linhaTemDados)) {
      if (incluir.has(uid)) exercicios.push({ uid, series: [] });
      return;
    }
    const series = [];
    linhas.forEach((linha) => {
      if (!linhaTemDados(linha)) return;
      const carga = lerCarga(linha.carga);
      const repeticoes = lerRepeticoes(linha.repeticoes);
      if (carga.erro || repeticoes.erro) {
        invalido = true;
        return;
      }
      series.push({
        numero: linha.numero,
        carga: carga.valor,
        repeticoes: repeticoes.valor,
        rir: linha.rir,
        concluida: linha.concluida,
      });
    });
    exercicios.push({ uid, series });
  });
  return { exercicios, invalido };
}

function textoPreenchido(valor) {
  return valor !== null && valor !== undefined && String(valor).trim() !== '';
}

function mesmoTexto(campo, esquerda, direita) {
  if (campo === 'repeticoes') {
    const primeiro = lerRepeticoes(esquerda);
    const segundo = lerRepeticoes(direita);
    if (primeiro.erro || segundo.erro) return String(esquerda) === String(direita);
    return primeiro.valor === segundo.valor;
  }
  const primeiro = lerCarga(esquerda);
  const segundo = lerCarga(direita);
  if (primeiro.erro || segundo.erro) return String(esquerda) === String(direita);
  return primeiro.valor === segundo.valor;
}

export function valoresHerdados(linhas, numero) {
  const anterior = (linhas || []).find((linha) => Number(linha.numero) === Number(numero) - 1);
  if (!anterior?.concluida) return null;
  const carga = anterior.carga === null || anterior.carga === undefined ? '' : String(anterior.carga);
  const repeticoes =
    anterior.repeticoes === null || anterior.repeticoes === undefined ? '' : String(anterior.repeticoes);
  if (!textoPreenchido(carga) && !textoPreenchido(repeticoes)) return null;
  return { carga, repeticoes };
}

function origemDoCampo(salva, campo, herdada, concluida) {
  const valorSalvo = salva ? String(salva[campo] ?? '') : '';
  const valorHerdado = herdada ? String(herdada[campo] ?? '') : '';
  if (concluida) return 'gravada';
  if (!textoPreenchido(valorSalvo)) return textoPreenchido(valorHerdado) ? 'herdada' : 'vazia';
  if (textoPreenchido(valorHerdado) && mesmoTexto(campo, valorSalvo, valorHerdado)) return 'herdada';
  return 'gravada';
}

export function preenchimentoDaSerie(linhas, numero, salva) {
  const herdada = valoresHerdados(linhas, numero);
  const concluida = Boolean(salva?.concluida);
  const cargaSalva = salva ? String(salva.carga ?? '') : '';
  const repsSalvas = salva ? String(salva.repeticoes ?? '') : '';
  const carga = concluida || textoPreenchido(cargaSalva) ? cargaSalva : herdada?.carga || '';
  const repeticoes = concluida || textoPreenchido(repsSalvas) ? repsSalvas : herdada?.repeticoes || '';
  return {
    carga,
    repeticoes,
    concluida,
    origemCarga: origemDoCampo(salva, 'carga', herdada, concluida),
    origemRepeticoes: origemDoCampo(salva, 'repeticoes', herdada, concluida),
    herdada,
  };
}

export function preenchimentoDoAquecimento(registro) {
  const concluida = Boolean(registro?.concluida);
  const carga =
    registro?.carga === null || registro?.carga === undefined || registro?.carga === ''
      ? ''
      : formatarCarga(registro.carga);
  const repeticoes =
    registro?.repeticoes === null || registro?.repeticoes === undefined || registro?.repeticoes === ''
      ? ''
      : String(registro.repeticoes);
  return {
    carga,
    repeticoes,
    concluida,
    origemCarga: concluida || textoPreenchido(carga) ? 'gravada' : 'vazia',
    origemRepeticoes: concluida || textoPreenchido(repeticoes) ? 'gravada' : 'vazia',
    herdada: null,
  };
}

export function aoFocarCampo(campo) {
  if (!campo || campo.origem !== 'herdada') return campo;
  return { ...campo, valor: '', origem: 'limpa' };
}

export function aoSairCampo(campo) {
  if (!campo || campo.origem !== 'limpa' || textoPreenchido(campo.valor)) return campo;
  const herdado = campo.herdado ?? '';
  return { ...campo, valor: herdado, origem: textoPreenchido(herdado) ? 'herdada' : 'vazia' };
}

export function aoEditarCampo(campo, valor) {
  const texto = valor ?? '';
  if (campo?.origem === 'limpa' && !textoPreenchido(texto)) return { ...campo, valor: texto };
  return { ...(campo || {}), valor: texto, origem: 'manual' };
}

export function rascunhoManual(linhas, numero, carga, repeticoes) {
  const herdada = valoresHerdados(linhas, numero);
  const cargaTexto = carga === null || carga === undefined ? '' : String(carga);
  const repsTexto = repeticoes === null || repeticoes === undefined ? '' : String(repeticoes);
  const cargaIgual = herdada ? mesmoTexto('carga', cargaTexto, herdada.carga) : !textoPreenchido(cargaTexto);
  const repsIguais = herdada
    ? mesmoTexto('repeticoes', repsTexto, herdada.repeticoes)
    : !textoPreenchido(repsTexto);
  if (cargaIgual && repsIguais) return null;
  return { carga: cargaTexto, repeticoes: repsTexto, concluida: false };
}

export function camposVisiveis(base, toque, chave) {
  if (toque && toque.chave === chave) {
    return {
      carga: toque.carga ?? '',
      repeticoes: toque.repeticoes ?? '',
      origemCarga: toque.origemCarga || 'vazia',
      origemRepeticoes: toque.origemRepeticoes || 'vazia',
      herdada: base?.herdada || null,
      concluida: Boolean(base?.concluida),
    };
  }
  return {
    carga: base?.carga || '',
    repeticoes: base?.repeticoes || '',
    origemCarga: base?.origemCarga || 'vazia',
    origemRepeticoes: base?.origemRepeticoes || 'vazia',
    herdada: base?.herdada || null,
    concluida: Boolean(base?.concluida),
  };
}

export function gravacaoDaSerie(linhas, numero, carga, repeticoes, salva) {
  if (salva?.concluida) return null;
  const proposta = rascunhoManual(linhas, numero, carga, repeticoes);
  const salvaCarga = salva ? String(salva.carga ?? '') : '';
  const salvaReps = salva ? String(salva.repeticoes ?? '') : '';
  if (!proposta) {
    if (!textoPreenchido(salvaCarga) && !textoPreenchido(salvaReps)) return null;
    return { carga: '', repeticoes: '', concluida: false };
  }
  if (mesmoTexto('carga', salvaCarga, proposta.carga) && mesmoTexto('repeticoes', salvaReps, proposta.repeticoes)) {
    return null;
  }
  return proposta;
}

export function contarConcluidas(linhas) {
  return (linhas || []).filter((linha) => linha.concluida).length;
}

export function resumoSessao(series) {
  const feitas = (series || []).filter((s) => s.concluida !== false);
  if (!feitas.length) return null;
  const cargas = feitas.map((s) => (s.carga === '' ? null : s.carga)).filter((c) => c !== null && c !== undefined);
  const reps = feitas
    .map((s) => (s.repeticoes === '' ? null : Number(s.repeticoes)))
    .filter((r) => r !== null && !Number.isNaN(r));
  return {
    series: feitas.length,
    maiorCarga: cargas.length ? Math.max(...cargas.map(Number)) : null,
    totalRepeticoes: reps.length ? reps.reduce((a, b) => a + b, 0) : null,
  };
}

export function descreverSeries(series) {
  return (series || [])
    .map((s) => {
      const carga = s.carga !== null && s.carga !== undefined ? `${formatarCarga(s.carga)} kg` : 'sem carga';
      const reps = s.repeticoes !== null && s.repeticoes !== undefined ? `${s.repeticoes}` : '–';
      return `${carga} × ${reps}`;
    })
    .join(' · ');
}

export function descansoPrescrito(exercicio) {
  if (Number(exercicio?.descansoSegundos) > 0) return Number(exercicio.descansoSegundos);
  const match = String(exercicio?.descanso || '').match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 60;
}

export function segundosDecorridos(execucao, agora = Date.now()) {
  if (!execucao) return 0;
  const base = Number(execucao.tempoAcumuladoSegundos) || 0;
  if (execucao.status === 'em_andamento' && execucao.retomadoEm) {
    const delta = Math.max(0, Math.floor((agora - new Date(execucao.retomadoEm).getTime()) / 1000));
    return Math.min(6 * 3600, base + delta);
  }
  return base;
}

export function descansoRestanteSegundos(execucao, agora = Date.now()) {
  if (!execucao?.descansoTerminaEm) return 0;
  const delta = new Date(execucao.descansoTerminaEm).getTime() - agora;
  if (delta <= 0) return 0;
  return Math.ceil(delta / 1000);
}

export function formatarRelogio(total) {
  const segundos = Math.max(0, Math.floor(total));
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = segundos % 60;
  return [horas, minutos, resto].map((n) => String(n).padStart(2, '0')).join(':');
}

export function formatarData(dataIso) {
  if (!dataIso) return '';
  const data = new Date(dataIso);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
