package com.healgym.web;

import com.healgym.service.HealthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class RequestCounterFilter extends OncePerRequestFilter {

  private final HealthService health;

  public RequestCounterFilter(HealthService health) {
    this.health = health;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    health.registerRequest(request.getMethod(), request.getRequestURI());
    chain.doFilter(request, response);
  }
}