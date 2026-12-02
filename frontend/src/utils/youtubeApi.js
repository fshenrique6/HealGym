const SCRIPT_ID = 'healgym-youtube-iframe-api';
let carregando = null;

function apiPronta() {
  return Boolean(typeof window !== 'undefined' && window.YT && window.YT.Player);
}

/** Carrega a YouTube IFrame Player API uma vez. */
export function carregarYoutubeApi() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube indisponível neste ambiente.'));
  }
  if (apiPronta()) return Promise.resolve(window.YT);
  if (carregando) return carregando;

  carregando = new Promise((resolve, reject) => {
    let concluido = false;
    const ok = () => {
      if (concluido) return;
      if (!apiPronta()) return;
      concluido = true;
      resolve(window.YT);
    };
    const falhou = (erro) => {
      if (concluido) return;
      concluido = true;
      carregando = null;
      reject(erro instanceof Error ? erro : new Error(String(erro)));
    };

    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        if (typeof anterior === 'function') anterior();
      } catch {
        // Outro consumidor não pode impedir o nosso carregamento.
      }
      ok();
    };

    let script = document.getElementById(SCRIPT_ID);
    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => falhou(new Error('Não foi possível carregar o player do YouTube.'));
      document.head.appendChild(script);
    } else if (apiPronta()) {
      ok();
    }

    window.setTimeout(() => {
      if (apiPronta()) ok();
      else falhou(new Error('Tempo esgotado ao carregar o YouTube.'));
    }, 12000);
  });

  return carregando;
}
