package com.healgym.service;

import com.healgym.model.User;
import java.util.function.LongSupplier;

public final class CadastroServico {

  public static final long EXPIRACAO_MS = 10L * 60 * 1000;
  public static final long COOLDOWN_MS = 60L * 1000;
  public static final long JANELA_MS = 15L * 60 * 1000;
  public static final long RETENCAO_MS = 24L * 60 * 60 * 1000;
  public static final int MAX_ENVIOS = 5;
  public static final int MAX_TENTATIVAS = 5;

  public static final class Falha extends RuntimeException {
    public final int status;

    public Falha(int status, String message) {
      super(message);
      this.status = status;
    }
  }

  public static final class EmailDuplicado extends RuntimeException {}

  public static final class Pendente {
    public String email;
    public String name;
    public String passwordHash;
    public String codeHash;
    public long expiresAt;
    public int attempts;
    public long lastSentAt;
    public int sends;
    public long sendWindowStart;
    public long createdAt;
    public long removeAt;
  }

  public interface Armazem {
    User buscarUsuario(String email);

    void salvarUsuario(User user);

    Pendente buscarPendente(String email);

    void salvarPendente(Pendente pendente);

    void removerPendente(String email);

    boolean consumirCodigo(String email, String codeHash);
  }

  public interface Envio {
    void enviarCodigo(String email, String codigo);
  }

  private final Armazem armazem;
  private final Envio envio;
  private final LongSupplier agora;

  public CadastroServico(Armazem armazem, Envio envio) {
    this(armazem, envio, System::currentTimeMillis);
  }

  public CadastroServico(Armazem armazem, Envio envio, LongSupplier agora) {
    this.armazem = armazem;
    this.envio = envio;
    this.agora = agora;
  }

  public void solicitar(String name, String email, String password) {
    if (armazem.buscarUsuario(email) != null) {
      throw new Falha(400, "E-mail já está em uso");
    }
    Pendente stored = armazem.buscarPendente(email);
    Pendente atual = stored == null ? new Pendente() : copiar(stored);
    if (stored == null) {
      atual.email = email;
      atual.createdAt = agora.getAsLong();
    }
    garantirEnvio(atual);
    atual.name = name;
    atual.passwordHash = User.hashSenha(password);
    publicar(atual, stored);
  }

  public void reenviar(String email) {
    if (armazem.buscarUsuario(email) != null) {
      throw new Falha(400, "E-mail já está em uso");
    }
    Pendente stored = armazem.buscarPendente(email);
    if (stored == null || stored.passwordHash == null) {
      throw new Falha(400, "Não há cadastro pendente para este e-mail.");
    }
    Pendente atual = copiar(stored);
    garantirEnvio(atual);
    publicar(atual, stored);
  }

  public User confirmar(String email, String code) {
    if (code == null || !code.matches("\\d{6}")) {
      throw new Falha(400, "Código inválido");
    }
    if (armazem.buscarUsuario(email) != null) {
      throw new Falha(400, "E-mail já está em uso");
    }
    Pendente pendente = armazem.buscarPendente(email);
    if (pendente == null || pendente.passwordHash == null) {
      throw new Falha(400, "Não há cadastro pendente para este e-mail.");
    }
    long now = agora.getAsLong();
    if (pendente.codeHash == null) {
      throw new Falha(400, "Código inválido. Solicite um novo código.");
    }
    if (now >= pendente.expiresAt) {
      throw new Falha(400, "Código expirado. Solicite um novo código.");
    }
    if (!User.codigoConfere(pendente.codeHash, code)) {
      pendente.attempts += 1;
      if (pendente.attempts >= MAX_TENTATIVAS) {
        pendente.codeHash = null;
        armazem.salvarPendente(pendente);
        throw new Falha(400, "Muitas tentativas incorretas. Solicite um novo código.");
      }
      armazem.salvarPendente(pendente);
      throw new Falha(400, "Código inválido");
    }
    String hash = pendente.codeHash;
    if (!armazem.consumirCodigo(email, hash)) {
      throw new Falha(400, "Código inválido. Solicite um novo código.");
    }
    User user = new User();
    user.setName(pendente.name);
    user.setEmail(pendente.email);
    user.setPasswordHash(pendente.passwordHash);
    user.setEmailVerified(true);
    try {
      armazem.salvarUsuario(user);
    } catch (EmailDuplicado e) {
      armazem.removerPendente(email);
      throw new Falha(400, "E-mail já está em uso");
    }
    armazem.removerPendente(email);
    return user;
  }

  private void garantirEnvio(Pendente atual) {
    long now = agora.getAsLong();
    if (atual.lastSentAt > 0 && now - atual.lastSentAt < COOLDOWN_MS) {
      throw new Falha(429, "Aguarde um minuto para solicitar outro código.");
    }
    if (atual.sendWindowStart > 0 && now - atual.sendWindowStart >= JANELA_MS) {
      atual.sends = 0;
      atual.sendWindowStart = now;
    }
    if (atual.sends >= MAX_ENVIOS) {
      throw new Falha(429, "Muitas solicitações de código. Tente novamente mais tarde.");
    }
    if (atual.sendWindowStart == 0) {
      atual.sendWindowStart = now;
    }
  }

  private void publicar(Pendente atual, Pendente snapshot) {
    long now = agora.getAsLong();
    String codigo = User.novoCodigo();
    atual.codeHash = User.sha256(codigo);
    atual.expiresAt = now + EXPIRACAO_MS;
    atual.attempts = 0;
    atual.lastSentAt = now;
    atual.sends += 1;
    atual.removeAt = now + RETENCAO_MS;
    armazem.salvarPendente(atual);
    try {
      envio.enviarCodigo(atual.email, codigo);
    } catch (RuntimeException ex) {
      if (snapshot == null) {
        armazem.removerPendente(atual.email);
      } else {
        armazem.salvarPendente(snapshot);
      }
      throw new Falha(500, "Erro ao enviar e-mail. Tente novamente.");
    }
  }

  static Pendente copiar(Pendente origem) {
    Pendente copia = new Pendente();
    copia.email = origem.email;
    copia.name = origem.name;
    copia.passwordHash = origem.passwordHash;
    copia.codeHash = origem.codeHash;
    copia.expiresAt = origem.expiresAt;
    copia.attempts = origem.attempts;
    copia.lastSentAt = origem.lastSentAt;
    copia.sends = origem.sends;
    copia.sendWindowStart = origem.sendWindowStart;
    copia.createdAt = origem.createdAt;
    copia.removeAt = origem.removeAt;
    return copia;
  }
}
