package com.healgym.controller;

import com.healgym.service.HealthService;
import com.healgym.util.Js;
import com.healgym.util.Json;
import java.util.Date;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RootController extends BaseController {

  private final HealthService health;

  public RootController(HealthService health) {
    this.health = health;
  }

  @GetMapping("/")
  public ResponseEntity<Object> root() {
    return ok(
        Json.obj(
            "message",
            "HealGym Backend is ALIVE!",
            "timestamp",
            Js.iso(new Date()),
            "status",
            "working"));
  }

  /** Readiness: verifica o banco; 200 quando UP, 503 quando DOWN. */
  @GetMapping("/api/health")
  public ResponseEntity<Object> health() {
    HealthService.Report report = health.readiness();
    return json(report.status(), report.body());
  }

  /** Liveness: só confirma que o processo responde, sem tocar no banco. */
  @GetMapping("/api/health/live")
  public ResponseEntity<Object> live() {
    HealthService.Report report = health.liveness();
    return json(report.status(), report.body());
  }
}