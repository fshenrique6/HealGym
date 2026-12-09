const COMUNICACAO = 'Não foi possível comunicar com o servidor. Tente novamente.';

export function falhaDeCadastro(error) {
  const texto = error?.message || '';
  const generica = !texto || texto === 'Erro na requisição';
  if (!error?.response || generica) {
    return { tipo: 'comunicacao', texto: COMUNICACAO };
  }
  return { tipo: 'erro', texto };
}

export function tipoDeRetorno(texto) {
  const mensagem = String(texto || '');
  if (/usuário criado com sucesso|cadastro realizado com sucesso/i.test(mensagem)) return 'sucesso';
  if (/enviamos um (novo )?código/i.test(mensagem)) return 'info';
  return 'erro';
}
