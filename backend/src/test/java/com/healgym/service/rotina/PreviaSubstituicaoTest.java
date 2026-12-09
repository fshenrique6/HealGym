package com.healgym.service.rotina;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PreviaSubstituicaoTest {

  @Test
  void anotacaoUsaAMesmaRegraDaTrocaENaoAlteraAAssinatura() {
    PerfilInterpretado perfil =
        Fase0Suporte.interpretar(Fase0Suporte.perfil("hipertrofia", "de_1_a_2_anos", "semanal_3_4", 4, 60));
    MotorRotina.Proposta proposta = Fase0Suporte.gerar(perfil);
    Map<String, Object> resposta = proposta.toMap();
    String assinatura = (String) resposta.get("assinatura");
    @SuppressWarnings("unchecked")
    List<Object> exercicios =
        (List<Object>) ((Map<?, ?>) ((List<?>) resposta.get("sessoes")).get(0)).get("exercicios");
    Map<String, Object> fantasma = new LinkedHashMap<>();
    fantasma.put("posicao", 999);
    fantasma.put("nome", "Inexistente");
    exercicios.add(fantasma);

    RotinaServico.anotarSubstituicoes(proposta, resposta);

    assertEquals(assinatura, resposta.get("assinatura"));
    assertEquals("erro", fantasma.get("substituicaoConsulta"));
    assertFalse(fantasma.containsKey("temSubstituicao"));

    boolean algumComAlternativa = false;
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> sessoes = (List<Map<String, Object>>) resposta.get("sessoes");
    for (Map<String, Object> sessaoMapa : sessoes) {
      MontadorSessao.Sessao origem = sessaoDa(proposta, String.valueOf(sessaoMapa.get("codigo")));
      @SuppressWarnings("unchecked")
      List<Map<String, Object>> itens = (List<Map<String, Object>>) sessaoMapa.get("exercicios");
      for (Map<String, Object> item : itens) {
        if ("erro".equals(item.get("substituicaoConsulta"))) {
          assertFalse(item.containsKey("temSubstituicao"));
          continue;
        }
        int posicao = MontadorSessao.numero(item.get("posicao"));
        boolean esperado =
            MotorRotina.existeOpcaoDeTroca(
                origem.itens, posicao, origem.modelo.foco, proposta.perfil, origem.minutos);
        assertEquals(esperado, item.get("temSubstituicao"));
        assertEquals(
            esperado,
            !MotorRotina.opcoesDeTroca(
                    origem.itens, posicao, origem.modelo.foco, proposta.perfil, origem.minutos)
                .isEmpty());
        if (esperado) {
          algumComAlternativa = true;
        }
      }
    }
    assertTrue(algumComAlternativa);
  }

  private static MontadorSessao.Sessao sessaoDa(MotorRotina.Proposta proposta, String codigo) {
    for (MontadorSessao.Sessao sessao : proposta.sessoes) {
      if (codigo.equals(sessao.codigo)) {
        return sessao;
      }
    }
    throw new AssertionError("Sessão ausente: " + codigo);
  }
}
