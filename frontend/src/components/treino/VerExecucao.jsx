import { useState } from 'react';
import styled from 'styled-components';
import { FiPlay } from 'react-icons/fi';
import { temVideoDemonstracao, videoDoExercicio } from '../../utils/videosDemonstracao';
import VideoDemonstracaoModal from './VideoDemonstracaoModal';

/**
 * Botão "Ver execução" + modal YouTube. Só renderiza quando o exercício
 * tem demonstração no catálogo local.
 */
const VerExecucao = ({ exercicio, variante = 'texto', className }) => {
  const [aberto, setAberto] = useState(false);
  const video = videoDoExercicio(exercicio);
  if (!temVideoDemonstracao(exercicio) || !video) return null;

  const nome = typeof exercicio?.nome === 'string' ? exercicio.nome : 'Exercício';

  return (
    <>
      <Botao
        type="button"
        className={className}
        $variante={variante}
        onClick={() => setAberto(true)}
        aria-haspopup="dialog"
      >
        <FiPlay aria-hidden="true" />
        Ver execução
      </Botao>
      <VideoDemonstracaoModal
        aberto={aberto}
        video={video}
        nomeExercicio={nome}
        onFechar={() => setAberto(false)}
      />
    </>
  );
};

const Botao = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  padding: ${({ $variante }) => ($variante === 'acao' ? '0.55rem 0.85rem' : '0.2rem 0')};
  border: ${({ $variante }) =>
    $variante === 'acao' ? '1px solid rgba(198, 169, 100, 0.28)' : 'none'};
  border-radius: ${({ $variante }) => ($variante === 'acao' ? '10px' : '0')};
  background: ${({ $variante }) =>
    $variante === 'acao' ? 'rgba(198, 169, 100, 0.08)' : 'transparent'};
  color: var(--accent);
  font-family: 'Marcellus', serif;
  font-size: ${({ $variante }) => ($variante === 'acao' ? '0.88rem' : '0.9rem')};
  line-height: 1.2;
  cursor: pointer;

  svg {
    font-size: 0.95rem;
  }

  &:hover {
    color: var(--text-primary);
  }
`;

export default VerExecucao;
