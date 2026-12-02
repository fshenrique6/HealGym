/**
 * Demonstrações curtas no YouTube (trecho em loop, sem áudio).
 * Os segundos foram marcados após inspeção visual de cada vídeo.
 */
const CATALOGO = [
  {
    exercicioId: 'medio-supino-reto-com-barra',
    youtubeId: 'rT7DgCr-3pg',
    inicioSegundos: 207,
    fimSegundos: 220,
  },
  {
    exercicioId: 'medio-supino-reto-com-halteres',
    youtubeId: 'Y_7aHqXeCfQ',
    inicioSegundos: 412,
    fimSegundos: 425,
  },
  {
    exercicioId: 'quadriceps_completo-agachamento-com-barra',
    youtubeId: '1oed-UmAxFs',
    inicioSegundos: 86,
    fimSegundos: 99,
  },
  {
    exercicioId: 'anterior-desenvolvimento-com-halteres',
    youtubeId: 'qEwKCR5JCog',
    inicioSegundos: 75,
    fimSegundos: 90,
  },
  {
    exercicioId: 'lateral-elevacao-lateral-com-halteres',
    youtubeId: '3VcKaXpzqRo',
    inicioSegundos: 74,
    fimSegundos: 88,
  },
  {
    exercicioId: 'longa-rosca-direta-com-barra',
    youtubeId: 'QZEqB6wUPxQ',
    inicioSegundos: 258,
    fimSegundos: 272,
  },
];

const POR_ID = new Map(CATALOGO.map((item) => [item.exercicioId, Object.freeze({ ...item })]));

export function idDoExercicio(exercicio) {
  if (!exercicio || typeof exercicio !== 'object') return '';
  const bruto = exercicio.exercicioId || exercicio.id;
  return typeof bruto === 'string' ? bruto.trim() : '';
}

export function videoDoExercicio(exercicioOuId) {
  const id =
    typeof exercicioOuId === 'string' ? exercicioOuId.trim() : idDoExercicio(exercicioOuId);
  if (!id) return null;
  return POR_ID.get(id) || null;
}

export function temVideoDemonstracao(exercicioOuId) {
  return Boolean(videoDoExercicio(exercicioOuId));
}

export function listarVideosDemonstracao() {
  return CATALOGO.map((item) => ({ ...item }));
}

export function duracaoDoTrecho(video) {
  if (!video) return 0;
  const inicio = Number(video.inicioSegundos);
  const fim = Number(video.fimSegundos);
  if (!Number.isFinite(inicio) || !Number.isFinite(fim) || fim <= inicio) return 0;
  return fim - inicio;
}
