package com.healgym.service.rotina;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.healgym.model.User;
import com.healgym.service.ExerciseDatabase;
import com.healgym.validation.TrainingProfile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * Varredura independente do motor de rotinas. Não altera produção: só gera propostas em memória e
 * registra violações. O arquivo de saída fica em {@code target/auditoria-motor.txt}.
 */
class AuditoriaVarreduraTest {

  private static final int SEED = 4242;
  private static final String[] OBJETIVOS = {"hipertrofia", "forca", "resistencia"};
  private static final int[] MINUTOS = {30, 45, 60, 75, 90, 120};

  @Test
  void varreduraNaoProduzViolacaoDuraERespondeAoPerfil() throws Exception {
    List<String> duras = new ArrayList<>();
    Map<String, Integer> qualidade = new LinkedHashMap<>();
    int geradas = 0;
    List<String> sensibilidade = new ArrayList<>();

    for (String objetivo : OBJETIVOS) {
      for (String experiencia : TrainingProfile.EXPERIENCES) {
        for (String frequencia : TrainingProfile.FREQUENCIES) {
          for (int dias = 1; dias <= 6; dias++) {
            for (int minutos : MINUTOS) {
              User.Profile perfil =
                  Fase0Suporte.perfil(objetivo, experiencia, frequencia, dias, minutos);
              geradas +=
                  auditar(
                      "academia|" + objetivo + "|" + experiencia + "|" + frequencia + "|" + dias + "d|" + minutos + "m",
                      Fase0Suporte.interpretar(perfil),
                      duras,
                      qualidade);
            }
          }
        }
      }
    }

    PreferenciasTreino[] cenarios = {
      preferencias(equip("halteres"), null),
      preferencias(equip("halteres", "banco"), null),
      preferencias(equip("maquina", "polia"), "maquinas"),
      preferencias(equip("barra", "banco", "halteres"), "livres"),
    };
    String[] nomes = {"so-halteres", "halteres-banco", "maquinas-polias", "livres-com-banco"};
    for (int i = 0; i < cenarios.length; i++) {
      for (String objetivo : OBJETIVOS) {
        for (int dias : new int[] {1, 3, 4, 6}) {
          for (int minutos : new int[] {30, 60, 90}) {
            User.Profile perfil = perfilRepresentativo(dias, objetivo, minutos);
            PerfilInterpretado interpretado =
                Fase0Suporte.interpretar(perfil, cenarios[i], -1);
            geradas +=
                auditar(
                    nomes[i] + "|" + objetivo + "|" + dias + "d|" + minutos + "m",
                    interpretado,
                    duras,
                    qualidade);
          }
        }
      }
    }

    for (String limitacao : PreferenciasTreino.LIMITACOES.keySet()) {
      Map<String, Object> bruto = baseEquipamentos(PreferenciasTreino.EQUIPAMENTOS.keySet().toArray(new String[0]));
      bruto.put("limitacoes", Arrays.asList(limitacao));
      PreferenciasTreino prefs = Fase0Suporte.preferencias(bruto);
      for (String objetivo : OBJETIVOS) {
        for (int dias : new int[] {3, 4, 6}) {
          User.Profile perfil = perfilRepresentativo(dias, objetivo, 60);
          geradas +=
              auditar(
                  "limitacao:" + limitacao + "|" + objetivo + "|" + dias + "d",
                  Fase0Suporte.interpretar(perfil, prefs, -1),
                  duras,
                  qualidade);
        }
      }
    }

    StringBuilder relatorio = new StringBuilder();
    relatorio.append("geradas=").append(geradas).append('\n');
    relatorio.append("duras=").append(duras.size()).append('\n');
    for (String dura : duras) {
      relatorio.append("DURA ").append(dura).append('\n');
    }
    for (Map.Entry<String, Integer> entrada : qualidade.entrySet()) {
      relatorio.append("QUALIDADE ").append(entrada.getKey()).append('=').append(entrada.getValue()).append('\n');
    }
    anexarSensibilidade(relatorio, sensibilidade);
    Path saida = Path.of("target", "auditoria-motor.txt");
    Files.createDirectories(saida.getParent());
    Files.writeString(saida, relatorio.toString(), StandardCharsets.UTF_8);

    assertTrue(duras.isEmpty(), "Violações duras do motor:\n" + String.join("\n", duras));
    assertTrue(sensibilidade.isEmpty(), "O perfil não alterou a prescrição:\n" + String.join("\n", sensibilidade));
    assertTrue(geradas > 3000, "A varredura gerou poucas propostas: " + geradas);
  }

  @Test
  void exemplosDeQualidade() {
    StringBuilder texto = new StringBuilder();
    for (int minutos : MINUTOS) {
      MotorRotina.Proposta proposta =
          gerarCanonico("hipertrofia", "de_2_a_5_anos", "semanal_5_mais", 6, minutos);
      texto.append("DUR6 ").append(minutos).append(' ').append(duracoes(proposta)).append('\n');
      for (Map<String, Object> linha : proposta.volume) {
        if (!"ok".equals(linha.get("status"))) {
          texto.append("  VOL ")
              .append(linha.get("codigo"))
              .append(' ')
              .append(linha.get("status"))
              .append(' ')
              .append(linha.get("efetivas"))
              .append('/')
              .append(linha.get("minimo"))
              .append('-')
              .append(linha.get("maximo"))
              .append('\n');
        }
      }
    }
    MotorRotina.Proposta avancado = gerarCanonico("hipertrofia", "mais_de_5_anos", "semanal_5_mais", 6, 75);
    Map<String, Integer> ids = new LinkedHashMap<>();
    for (MontadorSessao.Sessao sessao : avancado.sessoes) {
      for (Map<String, Object> item : sessao.itens) {
        ids.merge(String.valueOf(item.get("exercicioId")), 1, Integer::sum);
      }
    }
    texto.append("REPETIDOS-PPL6 ");
    for (Map.Entry<String, Integer> entrada : ids.entrySet()) {
      if (entrada.getValue() > 1) {
        texto.append(entrada.getKey()).append('x').append(entrada.getValue()).append(' ');
      }
    }
    texto.append('\n');
    int casos = 0;
    for (String objetivo : OBJETIVOS) {
      for (String experiencia : new String[] {"de_1_a_2_anos", "de_2_a_5_anos", "mais_de_5_anos"}) {
        for (String frequencia : new String[] {"semanal_3_4", "semanal_5_mais"}) {
          for (int dias = 4; dias <= 6; dias++) {
            for (int minutos : new int[] {60, 75, 90, 120}) {
              PerfilInterpretado perfil =
                  Fase0Suporte.interpretar(
                      Fase0Suporte.perfil(objetivo, experiencia, frequencia, dias, minutos));
              if (perfil.maxSessoes < 4) {
                continue;
              }
              MotorRotina.Proposta proposta = MotorRotina.gerar(new MotorRotina.Pedido(perfil, SEED));
              if (proposta.totalSessoes() < 4) {
                continue;
              }
              for (Map<String, Object> linha : proposta.volume) {
                if ("abaixo".equals(linha.get("status"))
                    && VolumeSemanal.GRANDES.contains(String.valueOf(linha.get("codigo")))) {
                  casos++;
                  if (casos <= 25) {
                    texto.append("ABAIXO ")
                        .append(objetivo)
                        .append(' ')
                        .append(experiencia)
                        .append(' ')
                        .append(frequencia)
                        .append(' ')
                        .append(dias)
                        .append("d ")
                        .append(minutos)
                        .append("m ")
                        .append(proposta.estrategia())
                        .append(' ')
                        .append(linha.get("codigo"))
                        .append(' ')
                        .append(linha.get("efetivas"))
                        .append('/')
                        .append(linha.get("minimo"))
                        .append('\n');
                  }
                }
              }
            }
          }
        }
      }
    }
    texto.append("ABAIXO-TOTAL ").append(casos).append('\n');
    System.out.println(texto);
  }

  @Test
  void seteDiasNaoExisteEPesoCorporalSozinhoERecusado() {
    User.Profile sete = Fase0Suporte.perfil("hipertrofia", "mais_de_5_anos", "semanal_5_mais", 7, 60);
    PerfilInterpretado lido = Fase0Suporte.interpretar(sete);
    assertNotEquals(7, lido.dias, "7 dias disponíveis não é opção; o valor inválido não pode virar 7 sessões.");
    assertTrue(lido.lacunas.contains("dias disponíveis") || lido.dias == PerfilInterpretado.DIAS_PADRAO);

    List<String> erros = new ArrayList<>();
    Map<String, Object> casa = new LinkedHashMap<>();
    casa.put("equipamentos", new ArrayList<>());
    PreferenciasTreino.ler(casa, erros);
    assertFalse(erros.isEmpty(), "Treino só com peso do corpo deveria ser recusado pelo catálogo atual.");
  }

  @Test
  void objetivoLegadoDeEmagrecimentoNaoViraPrescricaoPropria() {
    User.Profile perfil = new User.Profile();
    perfil.goals = Arrays.asList("emagrecimento", "perder peso");
    perfil.fitnessLevel = "intermediario";
    PerfilInterpretado lido = PerfilInterpretado.interpretar(perfil, PreferenciasTreino.padrao(), -1);
    assertTrue(
        "hipertrofia".equals(lido.objetivo),
        "Emagrecimento legado foi interpretado como " + lido.objetivo + ", não como objetivo próprio.");
  }

  private static int auditar(
      String rotulo, PerfilInterpretado perfil, List<String> duras, Map<String, Integer> qualidade) {
    MotorRotina.Proposta proposta;
    try {
      proposta = MotorRotina.gerar(new MotorRotina.Pedido(perfil, SEED));
    } catch (RuntimeException e) {
      if (duras.size() < 40) {
        duras.add(rotulo + " exceção " + e.getClass().getSimpleName() + ": " + e.getMessage());
      }
      somar(qualidade, "excecao");
      return 0;
    }
    int esperadas = Math.max(1, Math.min(perfil.dias, perfil.maxSessoes));
    if (proposta.totalSessoes() != esperadas) {
      if (duras.size() < 40) {
        duras.add(rotulo + " sessões " + proposta.totalSessoes() + " != " + esperadas);
      }
      somar(qualidade, "contagem-sessao");
    }
    if (proposta.totalSessoes() > 6 || proposta.totalSessoes() < 1) {
      if (duras.size() < 40) {
        duras.add(rotulo + " quantidade fora de 1 a 6: " + proposta.totalSessoes());
      }
    }

    Set<String> semana = new LinkedHashSet<>();
    Set<String> repetidosNaSemana = new LinkedHashSet<>();
    boolean semanaCheia = perfil.preferencias.todosEquipamentos() && proposta.totalSessoes() >= 4 && perfil.minutos >= 60;
    if (semanaCheia) {
      somar(qualidade, "semanas-cheias");
    }
    for (MontadorSessao.Sessao sessao : proposta.sessoes) {
      if (sessao.itens.isEmpty()) {
        somar(qualidade, "sessao-vazia");
        if (duras.size() < 40) {
          duras.add(rotulo + " sessão " + sessao.codigo + " sem exercícios");
        }
      }
      if (sessao.segundos() > sessao.minutos * 60L) {
        somar(qualidade, "estouro-tempo");
        boolean avisou = false;
        for (String aviso : sessao.avisos) {
          if (aviso.startsWith("Mesmo só com os exercícios essenciais")) {
            avisou = true;
          }
        }
        if (!avisou && duras.size() < 40) {
          duras.add(rotulo + " sessão " + sessao.codigo + " passa do tempo sem aviso");
        }
      }
      Set<String> naSessao = new LinkedHashSet<>();
      boolean primeiro = true;
      for (Map<String, Object> item : sessao.itens) {
        String id = String.valueOf(item.get("exercicioId"));
        ExerciseDatabase.Exercise exercicio = ExerciseDatabase.porId(id);
        if (exercicio == null) {
          if (duras.size() < 40) {
            duras.add(rotulo + " exercício inexistente " + id);
          }
          continue;
        }
        if (!naSessao.add(id)) {
          if (duras.size() < 40) {
            duras.add(rotulo + " duplicado na sessão " + sessao.codigo + ": " + id);
          }
          somar(qualidade, "duplicado-sessao");
        }
        if (!semana.add(id)) {
          repetidosNaSemana.add(id);
        }
        String motivo = perfil.preferencias.motivoExclusao(exercicio);
        if (motivo != null) {
          if (duras.size() < 40) {
            duras.add(rotulo + " " + motivo + " violado: " + id);
          }
          somar(qualidade, "restricao-" + motivo);
        }
        if (exercicio.dificuldade > SeletorExercicios.dificuldadeMaxima(perfil.nivelTecnico)) {
          if (duras.size() < 40) {
            duras.add(rotulo + " dificuldade " + exercicio.dificuldade + " acima do nível: " + id);
          }
          somar(qualidade, "dificuldade");
        }
        int series = MontadorSessao.numero(item.get("series"));
        if (series < 1 || series > 6) {
          if (duras.size() < 40) {
            duras.add(rotulo + " séries " + series + " em " + id);
          }
          somar(qualidade, "series");
        }
        int descanso = MontadorSessao.numero(item.get("descansoSegundos"));
        if (descanso < 30 || descanso > 240) {
          if (duras.size() < 40) {
            duras.add(rotulo + " descanso " + descanso + " em " + id);
          }
          somar(qualidade, "descanso");
        }
        String reps = String.valueOf(item.get("repeticoes"));
        if (perfil.nivelTecnico == 1 && reps.contains("4-6")) {
          if (duras.size() < 40) {
            duras.add(rotulo + " iniciante com 4-6 em " + id);
          }
          somar(qualidade, "faixa-iniciante");
        }
        if (primeiro && MontadorSessao.numero(item.get("seriesAproximacao")) < 1) {
          if (duras.size() < 40) {
            duras.add(rotulo + " primeiro exercício sem série leve: " + id);
          }
          somar(qualidade, "aquecimento");
        }
        primeiro = false;
      }
    }
    if (!repetidosNaSemana.isEmpty()) {
      somar(qualidade, "exercicio-repetido-na-semana");
    }
    for (Map<String, Object> linha : proposta.volume) {
      if ("abaixo".equals(linha.get("status"))) {
        somar(qualidade, "volume-abaixo:" + linha.get("codigo"));
        if (semanaCheia && VolumeSemanal.GRANDES.contains(String.valueOf(linha.get("codigo")))) {
          somar(qualidade, "grande-abaixo-semana-cheia");
        }
      }
      if ("acima".equals(linha.get("status"))) {
        somar(qualidade, "volume-acima:" + linha.get("codigo"));
      }
    }
    if (!proposta.gruposDescobertos.isEmpty() && perfil.preferencias.todosEquipamentos() && perfil.preferencias.limitacoes.isEmpty()) {
      somar(qualidade, "grande-zerado-academia-completa");
      if (duras.size() < 40) {
        duras.add(rotulo + " grupos zerados: " + proposta.gruposDescobertos);
      }
    }
    return 1;
  }

  private static void anexarSensibilidade(StringBuilder relatorio, List<String> falhas) {
    MotorRotina.Proposta hipertrofia = gerarCanonico("hipertrofia", "de_2_a_5_anos", "semanal_3_4", 4, 60);
    MotorRotina.Proposta forca = gerarCanonico("forca", "de_2_a_5_anos", "semanal_3_4", 4, 60);
    MotorRotina.Proposta resistencia = gerarCanonico("resistencia", "de_2_a_5_anos", "semanal_3_4", 4, 60);
    String a = assinaturaPrescricao(hipertrofia);
    String b = assinaturaPrescricao(forca);
    String c = assinaturaPrescricao(resistencia);
    relatorio.append("SENS objetivo-hipertrofia-igual-forca=").append(a.equals(b)).append('\n');
    relatorio.append("SENS objetivo-hipertrofia-igual-resistencia=").append(a.equals(c)).append('\n');
    relatorio.append("SENS objetivo-forca-igual-resistencia=").append(b.equals(c)).append('\n');

    MotorRotina.Proposta curto = gerarCanonico("hipertrofia", "de_1_a_2_anos", "semanal_3_4", 4, 30);
    MotorRotina.Proposta longo = gerarCanonico("hipertrofia", "de_1_a_2_anos", "semanal_3_4", 4, 120);
    relatorio.append("SENS minutos-30-igual-120=").append(assinaturaPrescricao(curto).equals(assinaturaPrescricao(longo))).append('\n');
    relatorio.append("SENS duracao-30=").append(duracoes(curto)).append('\n');
    relatorio.append("SENS duracao-120=").append(duracoes(longo)).append('\n');

    MotorRotina.Proposta iniciante = gerarCanonico("hipertrofia", "nunca", "nenhuma", 6, 60);
    MotorRotina.Proposta avancado = gerarCanonico("hipertrofia", "mais_de_5_anos", "semanal_5_mais", 6, 60);
    relatorio.append("SENS sessoes-iniciante-6dias=").append(iniciante.totalSessoes()).append('\n');
    relatorio.append("SENS sessoes-avancado-6dias=").append(avancado.totalSessoes()).append('\n');
    relatorio.append("SENS estrutura-iniciante=").append(iniciante.estrategia()).append('\n');
    relatorio.append("SENS estrutura-avancado=").append(avancado.estrategia()).append('\n');

    MotorRotina.Pedido variada = new MotorRotina.Pedido(
        Fase0Suporte.interpretar(Fase0Suporte.perfil("hipertrofia", "de_2_a_5_anos", "semanal_3_4", 4, 75)),
        SEED);
    variada.variacao = 7;
    MotorRotina.Proposta outra = MotorRotina.gerar(variada);
    MotorRotina.Proposta base = gerarCanonico("hipertrofia", "de_2_a_5_anos", "semanal_3_4", 4, 75);
    relatorio.append("SENS variacao-muda-exercicios=").append(!assinaturaPrescricao(base).equals(assinaturaPrescricao(outra))).append('\n');

    Map<String, Object> bruto = baseEquipamentos("barra", "halteres", "banco", "maquina", "polia", "barra_fixa");
    bruto.put("limitacoes", Arrays.asList("acima_cabeca", "carga_coluna", "flexao_joelho", "supino_barra", "afundos"));
    PreferenciasTreino limitado = Fase0Suporte.preferencias(bruto);
    MotorRotina.Proposta comLimite =
        MotorRotina.gerar(
            new MotorRotina.Pedido(
                Fase0Suporte.interpretar(
                    Fase0Suporte.perfil("forca", "mais_de_5_anos", "semanal_5_mais", 4, 75), limitado, -1),
                SEED));
    relatorio.append("SENS limitacoes-combinadas-sessoes=").append(comLimite.totalSessoes()).append('\n');
    relatorio.append("SENS limitacoes-combinadas-descobertos=").append(comLimite.gruposDescobertos).append('\n');
    int bloqueados = 0;
    for (MontadorSessao.Sessao sessao : comLimite.sessoes) {
      for (Map<String, Object> item : sessao.itens) {
        ExerciseDatabase.Exercise exercicio = ExerciseDatabase.porId(String.valueOf(item.get("exercicioId")));
        if (exercicio != null && limitado.motivoExclusao(exercicio) != null) {
          bloqueados++;
        }
      }
    }
    relatorio.append("SENS limitacoes-combinadas-violacoes=").append(bloqueados).append('\n');

    if (a.equals(b)) {
      falhas.add("Hipertrofia e força geraram a mesma prescrição.");
    }
    if (a.equals(c)) {
      falhas.add("Hipertrofia e resistência geraram a mesma prescrição.");
    }
    if (b.equals(c)) {
      falhas.add("Força e resistência geraram a mesma prescrição.");
    }
    if (assinaturaPrescricao(curto).equals(assinaturaPrescricao(longo))) {
      falhas.add("30 e 120 minutos geraram a mesma prescrição.");
    }
    if (iniciante.totalSessoes() >= avancado.totalSessoes()) {
      falhas.add("Iniciante parado teve tantas sessões quanto o avançado regular.");
    }
    if (bloqueados != 0) {
      falhas.add("Limitações combinadas deixaram exercício proibido na ficha.");
    }
  }

  private static MotorRotina.Proposta gerarCanonico(
      String objetivo, String experiencia, String frequencia, int dias, int minutos) {
    return MotorRotina.gerar(
        new MotorRotina.Pedido(
            Fase0Suporte.interpretar(Fase0Suporte.perfil(objetivo, experiencia, frequencia, dias, minutos)),
            SEED));
  }

  private static String assinaturaPrescricao(MotorRotina.Proposta proposta) {
    StringBuilder texto = new StringBuilder();
    for (MontadorSessao.Sessao sessao : proposta.sessoes) {
      texto.append(sessao.codigo).append(':');
      for (Map<String, Object> item : sessao.itens) {
        texto.append(item.get("exercicioId"))
            .append('/')
            .append(item.get("series"))
            .append('/')
            .append(item.get("repeticoes"))
            .append('/')
            .append(item.get("descansoSegundos"))
            .append(',');
      }
      texto.append(';');
    }
    return texto.toString();
  }

  private static String duracoes(MotorRotina.Proposta proposta) {
    List<String> valores = new ArrayList<>();
    for (MontadorSessao.Sessao sessao : proposta.sessoes) {
      valores.add(sessao.codigo + "=" + sessao.duracaoMinutos() + "min/" + sessao.itens.size() + "ex");
    }
    return String.join(",", valores);
  }

  private static User.Profile perfilRepresentativo(int dias, String objetivo, int minutos) {
    if (dias <= 3) {
      return Fase0Suporte.perfil(objetivo, "nunca", "nenhuma", dias, minutos);
    }
    if (dias == 4) {
      return Fase0Suporte.perfil(objetivo, "de_1_a_2_anos", "semanal_3_4", dias, minutos);
    }
    return Fase0Suporte.perfil(objetivo, "mais_de_5_anos", "semanal_5_mais", dias, minutos);
  }

  private static PreferenciasTreino preferencias(List<String> equipamentos, String preferencia) {
    Map<String, Object> bruto = baseEquipamentos(equipamentos.toArray(new String[0]));
    if (preferencia != null) {
      bruto.put("preferenciaEquipamento", preferencia);
    }
    return Fase0Suporte.preferencias(bruto);
  }

  private static Map<String, Object> baseEquipamentos(String... equipamentos) {
    Map<String, Object> bruto = new LinkedHashMap<>();
    bruto.put("equipamentos", Arrays.asList(equipamentos));
    bruto.put("preferenciaEquipamento", "indiferente");
    bruto.put("evitar", new ArrayList<>());
    bruto.put("limitacoes", new ArrayList<>());
    return bruto;
  }

  private static List<String> equip(String... valores) {
    return Arrays.asList(valores);
  }

  private static void somar(Map<String, Integer> qualidade, String chave) {
    qualidade.merge(chave, 1, Integer::sum);
  }
}
