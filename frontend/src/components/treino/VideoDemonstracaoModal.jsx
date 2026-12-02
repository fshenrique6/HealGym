import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import styled from 'styled-components';
import { FiX, FiYoutube } from 'react-icons/fi';
import { carregarYoutubeApi } from '../../utils/youtubeApi';
import {
  Cabecalho,
  cascaDialogo,
  Corpo,
  Fechar,
  Identidade,
  IdentidadeTexto,
  Marca,
  Overlay,
  Titulo,
} from '../modalPainelEstilos';

const VideoDemonstracaoModal = ({ aberto, video, nomeExercicio, onFechar }) => {
  const tituloId = useId();
  const dialogoRef = useRef(null);
  const fecharRef = useRef(null);
  const montagemRef = useRef(null);
  const playerRef = useRef(null);
  const vigilanteRef = useRef(null);
  const onFecharRef = useRef(onFechar);
  onFecharRef.current = onFechar;
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const reduzirMovimento =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!aberto) return undefined;
    fecharRef.current?.focus();
    const aoTeclar = (evento) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        onFecharRef.current?.();
      }
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberto]);

  useEffect(() => {
    if (!aberto || !video) {
      setErro('');
      setCarregando(false);
      return undefined;
    }

    let ativo = true;
    setErro('');
    setCarregando(true);

    const encerrarPlayer = () => {
      if (vigilanteRef.current) {
        window.clearInterval(vigilanteRef.current);
        vigilanteRef.current = null;
      }
      const player = playerRef.current;
      playerRef.current = null;
      if (!player) return;
      try {
        player.stopVideo?.();
      } catch {
        // Player já destruído.
      }
      try {
        player.destroy?.();
      } catch {
        // Ignora falha de destruição.
      }
    };

    const reiniciarTrecho = (player) => {
      try {
        player.seekTo(video.inicioSegundos, true);
        player.playVideo();
      } catch {
        // Se o seek falhar, o vigilante tenta de novo no próximo ciclo.
      }
    };

    const montar = async () => {
      try {
        const YT = await carregarYoutubeApi();
        if (!ativo || !montagemRef.current) return;
        encerrarPlayer();
        montagemRef.current.innerHTML = '';
        const alvo = document.createElement('div');
        montagemRef.current.appendChild(alvo);

        playerRef.current = new YT.Player(alvo, {
          videoId: video.youtubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            controls: 1,
            disablekb: 0,
            fs: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            mute: 1,
            start: Math.max(0, Math.floor(video.inicioSegundos)),
            end: Math.max(1, Math.ceil(video.fimSegundos)),
            origin: window.location.origin,
          },
          events: {
            onReady: (evento) => {
              if (!ativo) return;
              try {
                evento.target.mute();
                evento.target.seekTo(video.inicioSegundos, true);
                evento.target.playVideo();
              } catch {
                // Continua; o usuário ainda vê o player.
              }
              setCarregando(false);
            },
            onStateChange: (evento) => {
              if (!ativo) return;
              if (evento.data === YT.PlayerState.ENDED) {
                reiniciarTrecho(evento.target);
              }
            },
            onError: () => {
              if (!ativo) return;
              setCarregando(false);
              setErro('Não foi possível incorporar esta demonstração. A ficha segue disponível.');
            },
          },
        });

        vigilanteRef.current = window.setInterval(() => {
          const player = playerRef.current;
          if (!player || typeof player.getCurrentTime !== 'function') return;
          let agora = 0;
          try {
            agora = player.getCurrentTime();
          } catch {
            return;
          }
          if (agora >= video.fimSegundos - 0.15) {
            reiniciarTrecho(player);
          }
        }, 250);
      } catch (falha) {
        if (!ativo) return;
        setCarregando(false);
        setErro(
          falha?.message ||
            'Não foi possível carregar o player do YouTube. A ficha segue disponível.',
        );
      }
    };

    montar();

    return () => {
      ativo = false;
      encerrarPlayer();
    };
  }, [aberto, video]);

  if (typeof document === 'undefined') return null;

  const titulo = nomeExercicio || 'Demonstração';

  return createPortal(
    <AnimatePresence>
      {aberto && video && (
        <Overlay
          initial={reduzirMovimento ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduzirMovimento ? 0 : 0.18 }}
          onClick={() => onFecharRef.current?.()}
        >
          <Dialogo
            ref={dialogoRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
            initial={reduzirMovimento ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduzirMovimento ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: reduzirMovimento ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(evento) => evento.stopPropagation()}
          >
            <Cabecalho>
              <Identidade>
                <Marca aria-hidden="true">
                  <FiYoutube />
                </Marca>
                <IdentidadeTexto>
                  <Titulo id={tituloId}>{titulo}</Titulo>
                </IdentidadeTexto>
              </Identidade>
              <Fechar ref={fecharRef} type="button" aria-label="Fechar" onClick={() => onFecharRef.current?.()}>
                <FiX />
              </Fechar>
            </Cabecalho>
            <CorpoEstreito>
              <Palco>
                <Montagem ref={montagemRef} />
                {carregando && !erro && <Status>Carregando demonstração…</Status>}
                {erro && <Status $erro>{erro}</Status>}
              </Palco>
              <Rodape>
                Demonstração do canal ScottHermanFitness. O treino continua normalmente ao fechar.
              </Rodape>
            </CorpoEstreito>
          </Dialogo>
        </Overlay>
      )}
    </AnimatePresence>,
    document.body,
  );
};

const Dialogo = styled(motion.div)`
  width: min(100%, 720px);
  max-width: calc(100vw - 2.5rem);
  ${cascaDialogo}
  max-height: min(90vh, 820px);

  @media (max-width: 640px) {
    max-width: calc(100vw - 1.5rem);
  }
`;

const CorpoEstreito = styled(Corpo)`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 0.85rem;
`;

const Palco = styled.div`
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 12px;
  background: #0b0b0b;
  border: 1px solid rgba(255, 255, 255, 0.08);
`;

const Montagem = styled.div`
  position: absolute;
  inset: 0;

  iframe {
    width: 100%;
    height: 100%;
    border: 0;
  }
`;

const Status = styled.p`
  position: absolute;
  inset: 0;
  margin: 0;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  text-align: center;
  background: ${({ $erro }) => ($erro ? 'rgba(12, 12, 12, 0.92)' : 'rgba(12, 12, 12, 0.55)')};
  color: ${({ $erro }) => ($erro ? '#f0c7c7' : 'var(--text-secondary)')};
  font-family: 'Marcellus', serif;
  font-size: 0.95rem;
  line-height: 1.4;
`;

const Rodape = styled.p`
  margin: 0;
  color: var(--text-secondary);
  font-family: 'Marcellus', serif;
  font-size: 0.82rem;
  line-height: 1.4;
`;

export default VideoDemonstracaoModal;
