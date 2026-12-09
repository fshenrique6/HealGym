package com.healgym.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class HealthServiceTest {

  private HealthService servico(Runnable ping, long timeoutMs) {
    return new HealthService(ping, timeoutMs, "abc123", "test", "local");
  }

  @Test
  void retornaUpQuandoBancoResponde() {
    HealthService.Report r = servico(() -> {}, 1000).readiness();

    assertEquals(200, r.status());
    assertEquals("UP", r.body().get("status"));
    assertEquals("API Health OK", r.body().get("message"));
  }

  @Test
  void retornaDownComStatus503QuandoBancoFalha() {
    HealthService.Report r =
        servico(
                () -> {
                  throw new RuntimeException("mongodb+srv://user:senha@cluster");
                },
                1000)
            .readiness();

    assertEquals(503, r.status());
    assertEquals("DOWN", r.body().get("status"));
    assertFalse(r.body().toString().contains("senha"));
  }

  @Test
  @SuppressWarnings("unchecked")
  void retornaDownPorTimeoutQuandoBancoDemora() {
    HealthService.Report r =
        servico(
                () -> {
                  try {
                    Thread.sleep(2000);
                  } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                  }
                },
                100)
            .readiness();

    Map<String, Object> checks = (Map<String, Object>) r.body().get("checks");
    Map<String, Object> database = (Map<String, Object>) checks.get("database");
    assertEquals(503, r.status());
    assertEquals("timeout", database.get("error"));
  }

  @Test
  void livenessNaoConsultaOBanco() {
    HealthService.Report r =
        servico(
                () -> {
                  throw new IllegalStateException("não deveria ser chamado");
                },
                1000)
            .liveness();

    assertEquals(200, r.status());
    assertEquals("UP", r.body().get("status"));
  }

  @Test
  void contaApenasRequisicoesDaApi() {
    HealthService s = servico(() -> {}, 1000);

    s.registerRequest("GET", "/api/users");
    s.registerRequest("POST", "/api/auth/login");
    s.registerRequest("GET", "/api/health");
    s.registerRequest("GET", "/api/health/live");
    s.registerRequest("OPTIONS", "/api/users");
    s.registerRequest("GET", "/");

    assertEquals(2L, s.requestCount());
  }

  @Test
  void relatorioExpoeVersaoEContador() {
    HealthService s = servico(() -> {}, 1000);
    s.registerRequest("GET", "/api/workouts");

    Map<String, Object> body = s.readiness().body();

    assertEquals(1L, body.get("requestCount"));
    assertTrue(body.get("version").toString().contains("abc123"));
  }
}