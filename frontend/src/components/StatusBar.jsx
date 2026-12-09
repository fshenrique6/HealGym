import { useEffect, useState } from 'react';
import styled from 'styled-components';
import api from '../services/api';
import { STATUS_API, montarMensagemStatus } from '../utils/statusApi';

const INTERVALO_ATUALIZACAO_MS = 15000;

const StatusBar = () => {
  const [estado, setEstado] = useState(STATUS_API.CONECTANDO);
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let ativo = true;

    const atualizar = async () => {
      try {
        const resposta = await api.getHealth();
        if (!ativo) return;
        setDados(resposta);
        setEstado(STATUS_API.ONLINE);
      } catch (erro) {
        if (!ativo) return;
        if (erro.response?.status === 503) {
          setDados(erro.response.data);
          setEstado(STATUS_API.INSTAVEL);
        } else {
          setEstado(STATUS_API.OFFLINE);
        }
      }
    };

    atualizar();
    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') atualizar();
    }, INTERVALO_ATUALIZACAO_MS);

    return () => {
      ativo = false;
      clearInterval(intervalo);
    };
  }, []);

  return (
    <Barra role="status" aria-live="polite">
      <Ponto $estado={estado} aria-hidden="true" />
      {montarMensagemStatus(estado, dados)}
    </Barra>
  );
};

const CORES = {
  [STATUS_API.CONECTANDO]: '#9a9a9a',
  [STATUS_API.ONLINE]: '#4caf50',
  [STATUS_API.INSTAVEL]: '#C6A964',
  [STATUS_API.OFFLINE]: '#ff6b6b',
};

const Barra = styled.footer`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px 20px 24px;
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
  opacity: 0.85;
`;

const Ponto = styled.span`
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: ${({ $estado }) => CORES[$estado]};
`;

export default StatusBar;
