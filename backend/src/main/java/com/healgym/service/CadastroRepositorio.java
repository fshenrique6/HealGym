package com.healgym.service;

import com.healgym.model.User;
import com.healgym.repository.Db;
import com.healgym.repository.UserRepository;
import com.mongodb.ErrorCategory;
import com.mongodb.MongoWriteException;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.model.Filters;
import com.mongodb.client.model.FindOneAndUpdateOptions;
import com.mongodb.client.model.ReplaceOptions;
import com.mongodb.client.model.ReturnDocument;
import com.mongodb.client.model.Updates;
import java.util.Date;
import org.bson.Document;
import org.springframework.stereotype.Component;

@Component
public class CadastroRepositorio implements CadastroServico.Armazem {

  private final UserRepository users;
  private final MongoCollection<Document> pendentes;

  public CadastroRepositorio(UserRepository users, Db db) {
    this.users = users;
    this.pendentes = db.pendingRegistrations();
  }

  @Override
  public User buscarUsuario(String email) {
    return users.findOne(Filters.eq("email", email));
  }

  @Override
  public void salvarUsuario(User user) {
    try {
      users.save(user, true);
    } catch (MongoWriteException e) {
      if (e.getError().getCategory() == ErrorCategory.DUPLICATE_KEY) {
        throw new CadastroServico.EmailDuplicado();
      }
      throw e;
    }
  }

  @Override
  public CadastroServico.Pendente buscarPendente(String email) {
    return ler(pendentes.find(Filters.eq("email", email)).first());
  }

  @Override
  public void salvarPendente(CadastroServico.Pendente pendente) {
    pendentes.replaceOne(
        Filters.eq("email", pendente.email),
        documento(pendente),
        new ReplaceOptions().upsert(true));
  }

  @Override
  public void removerPendente(String email) {
    pendentes.deleteOne(Filters.eq("email", email));
  }

  @Override
  public boolean consumirCodigo(String email, String codeHash) {
    if (email == null || codeHash == null) {
      return false;
    }
    Document anterior =
        pendentes.findOneAndUpdate(
            Filters.and(Filters.eq("email", email), Filters.eq("codeHash", codeHash)),
            Updates.combine(Updates.set("codeHash", null), Updates.set("updatedAt", new Date())),
            new FindOneAndUpdateOptions().returnDocument(ReturnDocument.BEFORE));
    return anterior != null;
  }

  private static CadastroServico.Pendente ler(Document document) {
    if (document == null) {
      return null;
    }
    CadastroServico.Pendente pendente = new CadastroServico.Pendente();
    pendente.email = document.getString("email");
    pendente.name = document.getString("name");
    pendente.passwordHash = document.getString("passwordHash");
    pendente.codeHash = document.getString("codeHash");
    pendente.expiresAt = longo(document.get("expiresAt"));
    pendente.attempts = (int) longo(document.get("attempts"));
    pendente.lastSentAt = longo(document.get("lastSentAt"));
    pendente.sends = (int) longo(document.get("sends"));
    pendente.sendWindowStart = longo(document.get("sendWindowStart"));
    pendente.createdAt = longo(document.get("createdAt"));
    Object remove = document.get("expiraDocumento");
    pendente.removeAt = remove instanceof Date ? ((Date) remove).getTime() : longo(document.get("removeAt"));
    return pendente;
  }

  private static Document documento(CadastroServico.Pendente pendente) {
    Document document = new Document();
    document.put("email", pendente.email);
    document.put("name", pendente.name);
    document.put("passwordHash", pendente.passwordHash);
    document.put("codeHash", pendente.codeHash);
    document.put("expiresAt", pendente.expiresAt);
    document.put("attempts", pendente.attempts);
    document.put("lastSentAt", pendente.lastSentAt);
    document.put("sends", pendente.sends);
    document.put("sendWindowStart", pendente.sendWindowStart);
    document.put("createdAt", pendente.createdAt);
    document.put("removeAt", pendente.removeAt);
    document.put("expiraDocumento", new Date(pendente.removeAt));
    document.put("updatedAt", new Date());
    return document;
  }

  private static long longo(Object valor) {
    return valor instanceof Number ? ((Number) valor).longValue() : 0L;
  }
}
