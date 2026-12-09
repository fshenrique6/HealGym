package com.healgym.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.healgym.service.rotina.PreferenciasTreino;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class TrocaExercicioRegrasTest {

  @Test
  void exercicioNaoIniciadoPodeSerTrocado() {
    Document treino = treinoAberto();
    Document execucao = execucao("em_andamento", serie("abc", false, 40, 8));
    String antesTreino = treino.toJson();
    String antesExecucao = execucao.toJson();
    assertNull(ExecucaoRegras.motivoRecusaTroca(treino, execucao, "abc"));
    assertEquals(antesTreino, treino.toJson());
    assertEquals(antesExecucao, execucao.toJson());
  }

  @Test
  void cargaDigitadaSemConclusaoNaoBloqueia() {
    Document entrada =
        new Document("uid", "abc")
            .append("series", List.of(new Document("carga", 50).append("repeticoes", 10).append("concluida", false)))
            .append("aquecimento", new Document("carga", 20).append("repeticoes", 12).append("concluida", false));
    Document execucao = new Document("status", "em_andamento").append("exercicios", List.of(entrada));
    assertFalse(ExecucaoRegras.exercicioIniciado(execucao, "abc"));
    assertNull(ExecucaoRegras.motivoRecusaTroca(treinoAberto(), execucao, "abc"));
  }

  @Test
  void primeiraSerieConcluidaBloqueiaEPreservaORegistro() {
    Document serie = new Document("numero", 1).append("carga", 40).append("repeticoes", 8).append("concluida", true);
    Document execucao =
        new Document("status", "em_andamento").append("exercicios", List.of(new Document("uid", "abc").append("series", List.of(serie))));
    Document treino = treinoAberto();
    String antes = execucao.toJson();
    assertEquals(
        "Este exercício já foi iniciado e não pode ser substituído.",
        ExecucaoRegras.motivoRecusaTroca(treino, execucao, "abc"));
    assertEquals(antes, execucao.toJson());
    assertEquals(true, serie.getBoolean("concluida"));
    assertEquals(40, serie.get("carga"));
  }

  @Test
  void exercicioParcialEExercicioConcluidoFicamBloqueados() {
    Document parcial =
        execucao(
            "em_andamento",
            new Document("uid", "abc")
                .append(
                    "series",
                    List.of(
                        new Document("concluida", true).append("carga", 40),
                        new Document("concluida", false).append("carga", 40))));
    Document completo =
        execucao(
            "em_andamento",
            new Document("uid", "abc")
                .append(
                    "series",
                    List.of(new Document("concluida", true), new Document("concluida", true), new Document("concluida", true))));
    assertEquals(
        "Este exercício já foi iniciado e não pode ser substituído.",
        ExecucaoRegras.motivoRecusaTroca(treinoAberto(), parcial, "abc"));
    assertEquals(
        "Este exercício já foi iniciado e não pode ser substituído.",
        ExecucaoRegras.motivoRecusaTroca(treinoAberto(), completo, "abc"));
  }

  @Test
  void aquecimentoConcluidoBloqueiaEAquecimentoSoPreenchidoNao() {
    Document feito =
        new Document("uid", "abc")
            .append("series", List.of(new Document("concluida", false)))
            .append("aquecimento", new Document("concluida", true).append("carga", 20));
    Document rascunho =
        new Document("uid", "abc")
            .append("series", List.of(new Document("concluida", false)))
            .append("aquecimento", new Document("concluida", false).append("carga", 20));
    assertNotNull(
        ExecucaoRegras.motivoRecusaTroca(
            treinoAberto(), new Document("exercicios", List.of(feito)), "abc"));
    assertNull(
        ExecucaoRegras.motivoRecusaTroca(
            treinoAberto(), new Document("exercicios", List.of(rascunho)), "abc"));
  }

  @Test
  void treinoOuSessaoFinalizadaNaoAceitaTroca() {
    Document treino = treinoAberto();
    treino.put("realizado", true);
    Document execucao = execucao("em_andamento", serie("abc", false, null, null));
    String antesTreino = treino.toJson();
    String antesExecucao = execucao.toJson();
    assertEquals(
        "Não é possível trocar exercícios de um treino concluído",
        ExecucaoRegras.motivoRecusaTroca(treino, execucao, "abc"));
    assertEquals(antesTreino, treino.toJson());
    assertEquals(antesExecucao, execucao.toJson());

    Document sessaoFechada = execucao("concluida", serie("abc", false, 20, 8));
    String antesSessao = sessaoFechada.toJson();
    assertEquals(
        "Não é possível trocar exercícios de um treino concluído",
        ExecucaoRegras.motivoRecusaTroca(treinoAberto(), sessaoFechada, "abc"));
    assertEquals(antesSessao, sessaoFechada.toJson());
  }

  @Test
  void decisaoDeBloqueioNaoTemCaminhoDeConfirmacao() {
    Document treino = treinoAberto();
    Document execucao = execucao("em_andamento", serie("abc", true, 60, 6));
    String antes = execucao.toJson();
    String recusa = ExecucaoRegras.motivoRecusaTroca(treino, execucao, "abc");
    assertEquals("Este exercício já foi iniciado e não pode ser substituído.", recusa);
    assertEquals(antes, execucao.toJson());
    assertEquals(1, execucao.get("exercicios", List.class).size());
  }

  @Test
  void agachamentoTemAlternativaERestricaoEsvaziaALista() {
    ExerciseDatabase.Exercise atual = ExerciseDatabase.porId("quadriceps_completo-agachamento-com-barra");
    assertNotNull(atual);
    Map<String, Object> item = SessionPlanner.prescrever(atual, 2, "hipertrofia", true, "normal", null);
    List<Map<String, Object>> sozinho = List.of(item);
    List<Map<String, Object>> livres = SessionPlanner.alternativas(item, sozinho, 90, 2, "hipertrofia");
    assertFalse(livres.isEmpty());

    List<String> erros = new ArrayList<>();
    PreferenciasTreino joelhos =
        PreferenciasTreino.ler(Map.of("limitacoes", List.of("flexao_joelho")), erros);
    assertTrue(erros.isEmpty());
    assertTrue(SessionPlanner.alternativas(item, sozinho, 90, 2, "hipertrofia", joelhos).isEmpty());
  }

  @Test
  void sessaoLotadaNaoOfereceAlternativa() {
    ExerciseDatabase.Exercise atual = ExerciseDatabase.porId("quadriceps_completo-agachamento-com-barra");
    Map<String, Object> item = SessionPlanner.prescrever(atual, 2, "hipertrofia", true, "normal", null);
    List<Map<String, Object>> lotada = new ArrayList<>();
    lotada.add(item);
    for (ExerciseDatabase.Exercise outro : ExerciseDatabase.todos()) {
      lotada.add(Map.of("nome", outro.nome));
    }
    assertTrue(SessionPlanner.alternativas(item, lotada, 90, 2, "hipertrofia").isEmpty());
  }

  @Test
  void alternativasRespeitamEquipamentoEExerciciosEvitados() {
    ExerciseDatabase.Exercise atual = ExerciseDatabase.porId("quadriceps_completo-agachamento-com-barra");
    Map<String, Object> item = SessionPlanner.prescrever(atual, 2, "hipertrofia", true, "normal", null);
    List<Map<String, Object>> sozinho = List.of(item);
    List<Map<String, Object>> livres = SessionPlanner.alternativas(item, sozinho, 90, 2, "hipertrofia");
    assertFalse(livres.isEmpty());

    List<String> erros = new ArrayList<>();
    PreferenciasTreino halteres =
        PreferenciasTreino.ler(Map.of("equipamentos", List.of("halteres")), erros);
    assertTrue(erros.isEmpty());
    List<Map<String, Object>> comHalteres =
        SessionPlanner.alternativas(item, sozinho, 90, 2, "hipertrofia", halteres);
    boolean livreIncompativel = false;
    for (Map<String, Object> opcao : livres) {
      ExerciseDatabase.Exercise escolhido = ExerciseDatabase.porId((String) opcao.get("exercicioId"));
      assertNotNull(escolhido);
      if (!halteres.permite(escolhido)) {
        livreIncompativel = true;
      }
    }
    assertTrue(livreIncompativel);
    for (Map<String, Object> opcao : comHalteres) {
      ExerciseDatabase.Exercise escolhido = ExerciseDatabase.porId((String) opcao.get("exercicioId"));
      assertTrue(halteres.permite(escolhido));
      assertNotEquals(atual.id, escolhido.id);
    }

    String evitado = (String) livres.get(0).get("exercicioId");
    erros.clear();
    PreferenciasTreino semEsse = PreferenciasTreino.ler(Map.of("evitar", List.of(evitado)), erros);
    assertTrue(erros.isEmpty());
    for (Map<String, Object> opcao : SessionPlanner.alternativas(item, sozinho, 90, 2, "hipertrofia", semEsse)) {
      assertNotEquals(evitado, opcao.get("exercicioId"));
    }
  }

  private static Document treinoAberto() {
    return new Document("realizado", false)
        .append("exercicios", List.of(new Document("uid", "abc").append("nome", "Agachamento")));
  }

  private static Document serie(String uid, boolean concluida, Integer carga, Integer repeticoes) {
    Document serie = new Document("concluida", concluida);
    if (carga != null) {
      serie.append("carga", carga);
    }
    if (repeticoes != null) {
      serie.append("repeticoes", repeticoes);
    }
    return new Document("uid", uid).append("series", List.of(serie));
  }

  private static Document execucao(String status, Document entrada) {
    return new Document("status", status).append("exercicios", List.of(entrada));
  }
}
