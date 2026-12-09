package com.healgym.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import com.healgym.model.User;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class CadastroServicoTest {

  @Test
  void codigoCorretoCriaContaVerificadaSemGuardarSenhaNemCodigoEmClaro() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    assertEquals(1, codigos.size());
    assertNull(memoria.buscarUsuario("ana@example.com"));
    CadastroServico.Pendente pendente = memoria.buscarPendente("ana@example.com");
    assertNotEquals("Senha1a", pendente.passwordHash);
    assertTrue(pendente.passwordHash.startsWith("$2a$"));
    assertEquals(User.sha256(codigos.get(0)), pendente.codeHash);
    assertNotEquals(codigos.get(0), pendente.codeHash);

    User criada = servico.confirmar("ana@example.com", codigos.get(0));
    assertTrue(criada.isEmailVerified());
    assertTrue(criada.comparePassword("Senha1a"));
    assertFalse(criada.comparePassword("Senha1a") && criada.getPassword().equals("Senha1a"));
    assertNull(memoria.buscarPendente("ana@example.com"));
    assertEquals(criada, memoria.buscarUsuario("ana@example.com"));
    assertFalse(criada.toJson().toString().contains(codigos.get(0)));
    CadastroServico.Falha repetida =
        assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", codigos.get(0)));
    assertEquals("E-mail já está em uso", repetida.getMessage());
    assertSemCodigo(repetida, codigos.get(0));
  }

  @Test
  void codigoIncorretoNaoCriaConta() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String errado = errado(codigos.get(0));
    CadastroServico.Falha falha =
        assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", errado));
    assertEquals("Código inválido", falha.getMessage());
    assertSemCodigo(falha, codigos.get(0));
    assertNull(memoria.buscarUsuario("ana@example.com"));
    assertEquals(1, memoria.buscarPendente("ana@example.com").attempts);
    User criada = servico.confirmar("ana@example.com", codigos.get(0));
    assertTrue(criada.isEmailVerified());
  }

  @Test
  void codigoExpiradoPedeNovoEnvioEMantemAContaInexistente() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    AtomicLong agora = new AtomicLong(1_700_000_000_000L);
    CadastroServico servico = servico(memoria, codigos, agora, new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String antigo = codigos.get(0);
    agora.set(memoria.buscarPendente("ana@example.com").expiresAt);
    CadastroServico.Falha expirado =
        assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", antigo));
    assertEquals("Código expirado. Solicite um novo código.", expirado.getMessage());
    assertSemCodigo(expirado, antigo);
    assertNull(memoria.buscarUsuario("ana@example.com"));
    agora.addAndGet(CadastroServico.COOLDOWN_MS);
    servico.reenviar("ana@example.com");
    assertNotEquals(antigo, codigos.get(1));
    assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", antigo));
    User criada = servico.confirmar("ana@example.com", codigos.get(1));
    assertTrue(criada.comparePassword("Senha1a"));
  }

  @Test
  void excessoDeTentativasInvalidaOCodigo() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String codigo = codigos.get(0);
    String errado = errado(codigo);
    for (int tentativa = 1; tentativa < CadastroServico.MAX_TENTATIVAS; tentativa++) {
      CadastroServico.Falha falha =
          assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", errado));
      assertEquals("Código inválido", falha.getMessage());
    }
    CadastroServico.Falha limite =
        assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", errado));
    assertEquals("Muitas tentativas incorretas. Solicite um novo código.", limite.getMessage());
    assertSemCodigo(limite, codigo);
    assertNull(memoria.buscarPendente("ana@example.com").codeHash);
    CadastroServico.Falha depois =
        assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", codigo));
    assertEquals("Código inválido. Solicite um novo código.", depois.getMessage());
    assertNull(memoria.buscarUsuario("ana@example.com"));
  }

  @Test
  void reenvioRespeitaIntervaloFrequenciaEInvalidaOCodigoAnterior() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    AtomicLong agora = new AtomicLong(1_700_000_000_000L);
    CadastroServico servico = servico(memoria, codigos, agora, new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String hash = memoria.buscarPendente("ana@example.com").passwordHash;
    CadastroServico.Falha cedo =
        assertThrows(CadastroServico.Falha.class, () -> servico.reenviar("ana@example.com"));
    assertEquals("Aguarde um minuto para solicitar outro código.", cedo.getMessage());
    assertEquals(hash, memoria.buscarPendente("ana@example.com").passwordHash);
    assertEquals(1, codigos.size());

    for (int envio = 1; envio < CadastroServico.MAX_ENVIOS; envio++) {
      agora.addAndGet(CadastroServico.COOLDOWN_MS);
      servico.reenviar("ana@example.com");
    }
    assertEquals(CadastroServico.MAX_ENVIOS, memoria.buscarPendente("ana@example.com").sends);
    agora.addAndGet(CadastroServico.COOLDOWN_MS);
    CadastroServico.Falha limite =
        assertThrows(CadastroServico.Falha.class, () -> servico.reenviar("ana@example.com"));
    assertEquals("Muitas solicitações de código. Tente novamente mais tarde.", limite.getMessage());
    agora.set(memoria.buscarPendente("ana@example.com").sendWindowStart + CadastroServico.JANELA_MS);
    servico.reenviar("ana@example.com");
    assertEquals(1, memoria.buscarPendente("ana@example.com").sends);
    assertEquals(hash, memoria.buscarPendente("ana@example.com").passwordHash);
    String ultimo = codigos.get(codigos.size() - 1);
    assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", codigos.get(0)));
    assertTrue(servico.confirmar("ana@example.com", ultimo).comparePassword("Senha1a"));
  }

  @Test
  void emailJaCadastradoNaoRecebeCodigo() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    User antiga = new User();
    antiga.setName("Ana Silva");
    antiga.setEmail("ana@example.com");
    antiga.setPasswordHash(User.hashSenha("Senha1a"));
    memoria.salvarUsuario(antiga);
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    CadastroServico.Falha falha =
        assertThrows(
            CadastroServico.Falha.class, () -> servico.solicitar("Outra Pessoa", "ana@example.com", "Senha2b"));
    assertEquals("E-mail já está em uso", falha.getMessage());
    assertTrue(codigos.isEmpty());
    assertNull(memoria.buscarPendente("ana@example.com"));
    assertTrue(memoria.buscarUsuario("ana@example.com").comparePassword("Senha1a"));
  }

  @Test
  void antesDaConfirmacaoNaoExisteContaParaAutenticar() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    assertNull(memoria.buscarUsuario("ana@example.com"));
    User bloqueada = new User();
    bloqueada.setEmail("pendente@example.com");
    bloqueada.setPasswordHash(User.hashSenha("Senha1a"));
    bloqueada.setEmailVerified(false);
    assertTrue(bloqueada.comparePassword("Senha1a"));
    assertFalse(bloqueada.isEmailVerified());
    User criada = servico.confirmar("ana@example.com", codigos.get(0));
    assertTrue(criada.isEmailVerified());
    assertTrue(criada.comparePassword("Senha1a"));
  }

  @Test
  void cadastroInterrompidoPodeSerRetomadoComNovaSenhaENovoCodigo() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    AtomicLong agora = new AtomicLong(1_700_000_000_000L);
    CadastroServico servico = servico(memoria, codigos, agora, new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    assertNull(memoria.buscarUsuario("ana@example.com"));
    agora.addAndGet(CadastroServico.COOLDOWN_MS);
    servico.solicitar("Ana Souza", "ana@example.com", "Senha2b");
    assertThrows(CadastroServico.Falha.class, () -> servico.confirmar("ana@example.com", codigos.get(0)));
    User criada = servico.confirmar("ana@example.com", codigos.get(1));
    assertEquals("Ana Souza", criada.getName());
    assertTrue(criada.comparePassword("Senha2b"));
    assertFalse(criada.comparePassword("Senha1a"));
  }

  @Test
  void falhaDeEmailDesfazOPendenteENaoExpoeOCodigo() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    AtomicBoolean falhar = new AtomicBoolean(true);
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), falhar);
    CadastroServico.Falha falha =
        assertThrows(
            CadastroServico.Falha.class, () -> servico.solicitar("Ana Silva", "ana@example.com", "Senha1a"));
    assertEquals(500, falha.status);
    assertEquals("Erro ao enviar e-mail. Tente novamente.", falha.getMessage());
    assertNull(falha.getCause());
    assertSemCodigo(falha, codigos.get(0));
    assertNull(memoria.buscarPendente("ana@example.com"));
    assertNull(memoria.buscarUsuario("ana@example.com"));
  }

  @Test
  void falhaNoReenvioRestauraOCodigoAnterior() {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    AtomicLong agora = new AtomicLong(1_700_000_000_000L);
    AtomicBoolean falhar = new AtomicBoolean(false);
    CadastroServico servico = servico(memoria, codigos, agora, falhar);
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String hash = memoria.buscarPendente("ana@example.com").codeHash;
    agora.addAndGet(CadastroServico.COOLDOWN_MS);
    falhar.set(true);
    CadastroServico.Falha falha =
        assertThrows(CadastroServico.Falha.class, () -> servico.reenviar("ana@example.com"));
    assertEquals("Erro ao enviar e-mail. Tente novamente.", falha.getMessage());
    assertNull(falha.getCause());
    assertSemCodigo(falha, codigos.get(codigos.size() - 1));
    assertEquals(hash, memoria.buscarPendente("ana@example.com").codeHash);
    falhar.set(false);
    User criada = servico.confirmar("ana@example.com", codigos.get(0));
    assertTrue(criada.isEmailVerified());
  }

  @Test
  void confirmacoesSimultaneasCriamUmaUnicaConta() throws Exception {
    Memoria memoria = new Memoria();
    List<String> codigos = new ArrayList<>();
    CadastroServico servico = servico(memoria, codigos, new AtomicLong(1_700_000_000_000L), new AtomicBoolean(false));
    servico.solicitar("Ana Silva", "ana@example.com", "Senha1a");
    String codigo = codigos.get(0);
    ExecutorService pool = Executors.newFixedThreadPool(2);
    CountDownLatch prontos = new CountDownLatch(2);
    CountDownLatch seguir = new CountDownLatch(1);
    try {
      Future<Object> primeira = pool.submit(() -> confirmarJunto(servico, codigo, prontos, seguir));
      Future<Object> segunda = pool.submit(() -> confirmarJunto(servico, codigo, prontos, seguir));
      prontos.await();
      seguir.countDown();
      int contas = 0;
      int recusas = 0;
      for (Future<Object> futura : List.of(primeira, segunda)) {
        Object resultado = futura.get();
        if (resultado instanceof User) {
          contas += 1;
          assertTrue(((User) resultado).isEmailVerified());
        } else if (resultado instanceof CadastroServico.Falha) {
          recusas += 1;
          assertSemCodigo((CadastroServico.Falha) resultado, codigo);
        } else {
          fail("Resultado inesperado");
        }
      }
      assertEquals(1, contas);
      assertEquals(1, recusas);
      assertEquals(1, memoria.usuarios.size());
    } finally {
      pool.shutdownNow();
    }
  }

  @Test
  void usuarioAntigoSemCampoContinuaVerificadoEOsFluxosDeCodigoSeguem() {
    String senha = User.hashSenha("Senha1a");
    Document documento =
        new Document("name", "Ana Silva").append("email", "ana@example.com").append("password", senha);
    User antiga = User.fromDocument(documento);
    assertTrue(antiga.isEmailVerified());
    assertTrue(antiga.comparePassword("Senha1a"));
    antiga.prepareForSave(false);
    assertFalse(antiga.toDocument().containsKey("emailVerified"));
    assertTrue(antiga.comparePassword("Senha1a"));

    String token = antiga.createPasswordResetToken();
    assertEquals(User.sha256(token), antiga.toDocument().getString("passwordResetToken"));
    assertNotEquals(token, antiga.toDocument().getString("passwordResetToken"));
    assertFalse(antiga.toJson().containsKey("passwordResetToken"));
    assertFalse(antiga.toJson().toString().contains(token));

    String codigo = antiga.beginEmailChange("nova@example.com");
    assertTrue(antiga.matchesEmailChangeCode(codigo));
    assertFalse(antiga.matchesEmailChangeCode(errado(codigo)));
    assertFalse(antiga.toJson().containsKey("emailChangeCodeHash"));
    assertFalse(antiga.toJson().toString().contains(codigo));
    assertEquals("nova@example.com", antiga.getEmailChangeNewEmail());

    User marcado = User.fromDocument(new Document("emailVerified", false).append("password", senha));
    assertFalse(marcado.isEmailVerified());
    User explicito = User.fromDocument(new Document("emailVerified", true).append("password", senha));
    assertTrue(explicito.isEmailVerified());
  }

  @Test
  void envioRecusaCodigoForaDoFormatoSemEnviar() {
    EmailService emails = new EmailService();
    IllegalStateException falha =
        assertThrows(IllegalStateException.class, () -> emails.sendRegistrationCode("ana@example.com", "12345"));
    assertEquals("Falha ao enviar e-mail de verificação.", falha.getMessage());
    assertFalse(falha.getMessage().contains("12345"));
  }

  private static Object confirmarJunto(
      CadastroServico servico, String codigo, CountDownLatch prontos, CountDownLatch seguir) {
    prontos.countDown();
    try {
      seguir.await();
      return servico.confirmar("ana@example.com", codigo);
    } catch (CadastroServico.Falha falha) {
      return falha;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return e;
    }
  }

  private static CadastroServico servico(
      Memoria memoria, List<String> codigos, AtomicLong agora, AtomicBoolean falhar) {
    return new CadastroServico(
        memoria,
        (email, codigo) -> {
          codigos.add(codigo);
          if (falhar.get()) {
            throw new IllegalStateException("smtp " + codigo);
          }
        },
        agora::get);
  }

  private static String errado(String codigo) {
    return "000000".equals(codigo) ? "000001" : "000000";
  }

  private static void assertSemCodigo(CadastroServico.Falha falha, String codigo) {
    if (falha.getMessage() != null && falha.getMessage().contains(codigo)) {
      fail("A mensagem de erro expôs o código de verificação");
    }
    if (falha.getCause() != null) {
      fail("A falha encadeou a causa do envio");
    }
  }

  private static final class Memoria implements CadastroServico.Armazem {
    private final Map<String, User> usuarios = new ConcurrentHashMap<>();
    private final Map<String, CadastroServico.Pendente> pendentes = new ConcurrentHashMap<>();

    @Override
    public synchronized User buscarUsuario(String email) {
      return usuarios.get(email);
    }

    @Override
    public synchronized void salvarUsuario(User user) {
      if (usuarios.containsKey(user.getEmail())) {
        throw new CadastroServico.EmailDuplicado();
      }
      usuarios.put(user.getEmail(), user);
    }

    @Override
    public synchronized CadastroServico.Pendente buscarPendente(String email) {
      return pendentes.get(email);
    }

    @Override
    public synchronized void salvarPendente(CadastroServico.Pendente pendente) {
      pendentes.put(pendente.email, CadastroServico.copiar(pendente));
    }

    @Override
    public synchronized void removerPendente(String email) {
      pendentes.remove(email);
    }

    @Override
    public synchronized boolean consumirCodigo(String email, String codeHash) {
      CadastroServico.Pendente pendente = pendentes.get(email);
      if (pendente == null || codeHash == null || !codeHash.equals(pendente.codeHash)) {
        return false;
      }
      pendente.codeHash = null;
      return true;
    }
  }
}
