package com.healgym.controller;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.healgym.web.ApiException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GeradorTreinoTest {

  @Test
  void pedidoSemFocoERecusadoEPedidoAvulsoSegue() {
    ApiException vazio = assertThrows(ApiException.class, () -> WorkoutController.exigirGeradorAtual(Map.of()));
    assertEquals(410, vazio.getStatus());
    assertEquals(
        "O gerador antigo não está mais disponível. Monte a rotina ou escolha um treino avulso.",
        vazio.getBody().get("message"));

    ApiException ausente = assertThrows(ApiException.class, () -> WorkoutController.exigirGeradorAtual(null));
    assertEquals(410, ausente.getStatus());

    Map<String, Object> legado = new LinkedHashMap<>();
    legado.put("grupamento", "PEITO");
    legado.put("tempoDisponivel", 60);
    assertThrows(ApiException.class, () -> WorkoutController.exigirGeradorAtual(legado));

    Map<String, Object> avulso = new LinkedHashMap<>();
    avulso.put("foco", "superior");
    avulso.put("tempoDisponivel", 45);
    assertDoesNotThrow(() -> WorkoutController.exigirGeradorAtual(avulso));
  }
}
