package com.healgym.service;

import com.healgym.config.Env;
import com.healgym.repository.Db;
import com.healgym.util.Js;
import com.healgym.util.Json;
import java.lang.management.ManagementFactory;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Monta os relatórios de saúde da API.
 *
 * <ul>
 *   <li>liveness: o processo está de pé; não consulta nenhuma dependência.
 *   <li>readiness: o processo está de pé e consegue falar com o banco de dados.
 * </ul>
 */
@Service
public class HealthService {

  private static final long DATABASE_TIMEOUT_MS = 3000;
  private static final long BYTES_PER_MB = 1024L * 1024L;

  public record Report(int status, Map<String, Object> body) {}

  private final Runnable pingDatabase;
  private final long databaseTimeoutMs;
  private final String commit;
  private final String environment;
  private final String instance;
  private final AtomicLong requests = new AtomicLong();

  @Autowired
  public HealthService(Db db) {
    this(
        db::ping,
        DATABASE_TIMEOUT_MS,
        Env.orDefault("RENDER_GIT_COMMIT", "unknown"),
        Env.orDefault("NODE_ENV", "development"),
        Env.orDefault("RENDER_INSTANCE_ID", "local"));
  }

  HealthService(
      Runnable pingDatabase,
      long databaseTimeoutMs,
      String commit,
      String environment,
      String instance) {
    this.pingDatabase = pingDatabase;
    this.databaseTimeoutMs = databaseTimeoutMs;
    this.commit = commit;
    this.environment = environment;
    this.instance = instance;
  }

  /** Conta uma requisição, ignorando preflight do CORS e as próprias rotas de health. */
  public void registerRequest(String method, String uri) {
    if (isCountable(method, uri)) {
      requests.incrementAndGet();
    }
  }

  public long requestCount() {
    return requests.get();
  }

  static boolean isCountable(String method, String uri) {
    if (uri == null || "OPTIONS".equalsIgnoreCase(method)) {
      return false;
    }
    if (uri.equals("/api/health") || uri.startsWith("/api/health/")) {
      return false;
    }
    return uri.startsWith("/api/");
  }

  /** Liveness: responde sempre 200 enquanto o processo estiver respondendo. */
  public Report liveness() {
    return new Report(
        200,
        Json.obj("status", "UP", "timestamp", now(), "uptimeSeconds", uptimeSeconds()));
  }

  /** Readiness: 200 quando o banco responde, 503 quando não. */
  public Report readiness() {
    Map<String, Object> database = checkDatabase();
    boolean up = "UP".equals(database.get("status"));

    Runtime runtime = Runtime.getRuntime();
    long maxBytes = runtime.maxMemory();

    Map<String, Object> body =
        Json.obj(
            "status", up ? "UP" : "DOWN",
            "message", up ? "API Health OK" : "API Health DEGRADED",
            "timestamp", now(),
            "uptimeSeconds", uptimeSeconds(),
            "requestCount", requestCount(),
            "version",
                Json.obj(
                    "commit", commit,
                    "environment", environment,
                    "instance", instance),
            "checks", Json.obj("database", database),
            "system",
                Json.obj(
                    "javaVersion", System.getProperty("java.version"),
                    "processors", runtime.availableProcessors(),
                    "memoryUsedMb", (runtime.totalMemory() - runtime.freeMemory()) / BYTES_PER_MB,
                    "memoryMaxMb", maxBytes == Long.MAX_VALUE ? null : maxBytes / BYTES_PER_MB));

    return new Report(up ? 200 : 503, body);
  }

  private Map<String, Object> checkDatabase() {
    long start = System.nanoTime();
    CompletableFuture<Void> attempt = CompletableFuture.runAsync(pingDatabase);
    try {
      attempt.get(databaseTimeoutMs, TimeUnit.MILLISECONDS);
      return Json.obj("status", "UP", "latencyMs", elapsedMs(start));
    } catch (TimeoutException e) {
      attempt.cancel(true);
      return down(start, "timeout");
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return down(start, "interrupted");
    } catch (ExecutionException | RuntimeException e) {
      // Motivo genérico de propósito: a mensagem do driver pode conter a URI de conexão.
      return down(start, "unavailable");
    }
  }

  private static Map<String, Object> down(long start, String reason) {
    return Json.obj("status", "DOWN", "latencyMs", elapsedMs(start), "error", reason);
  }

  private static long elapsedMs(long startNanos) {
    return (System.nanoTime() - startNanos) / 1_000_000;
  }

  private static long uptimeSeconds() {
    return ManagementFactory.getRuntimeMXBean().getUptime() / 1000;
  }

  private static String now() {
    return Js.iso(new Date());
  }
}