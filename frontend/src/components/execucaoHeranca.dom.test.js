import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { Window } from 'happy-dom';

const ID = '507f1f77bcf86cd799439011';

function treinoInicial() {
  return {
    titulo: 'Pernas',
    letraTreino: 'A',
    tipoDivisao: 'abc',
    realizado: false,
    execucaoPermitida: true,
    exercicios: [
      {
        uid: 'leg',
        exercicioId: 'ex-leg',
        nome: 'Leg Press',
        series: 3,
        repeticoes: '10',
        descanso: '60s',
        descansoSegundos: 60,
        seriesAproximacao: 0,
        grupo: 'pernas',
        tipoCarga: 'peso',
      },
      {
        uid: 'remada',
        exercicioId: 'ex-remada',
        nome: 'Remada',
        series: 3,
        repeticoes: '8',
        descanso: '60s',
        descansoSegundos: 60,
        seriesAproximacao: 0,
        grupo: 'costas',
        tipoCarga: 'peso',
      },
    ],
  };
}

function sessaoInicial() {
  const agora = new Date().toISOString();
  return {
    status: 'em_andamento',
    iniciadoEm: agora,
    retomadoEm: agora,
    tempoAcumuladoSegundos: 0,
    exercicios: [],
    pulados: [],
    exercicioAtualUid: 'leg',
    serieAtual: 1,
  };
}

function copiar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

function instalarDom() {
  const janela = new Window({ url: `http://localhost:3000/treino/${ID}/executar` });
  if (typeof janela.matchMedia !== 'function') {
    janela.matchMedia = () => ({
      matches: false,
      media: '',
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    });
  }
  if (!janela.ResizeObserver) {
    janela.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  const nomes = [
    'document',
    'navigator',
    'HTMLElement',
    'Element',
    'Node',
    'Text',
    'Comment',
    'DocumentFragment',
    'MutationObserver',
    'HTMLInputElement',
    'SVGElement',
    'Event',
    'InputEvent',
    'FocusEvent',
    'KeyboardEvent',
    'MouseEvent',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'localStorage',
    'sessionStorage',
    'DOMParser',
    'NodeFilter',
    'ResizeObserver',
    'matchMedia',
  ];
  const animacaoFalsa = {
    cancel() {},
    finish() {},
    play() {},
    pause() {},
    persist() {},
    addEventListener() {},
    removeEventListener() {},
    finished: Promise.resolve(),
    playState: 'finished',
    currentTime: 0,
  };
  janela.HTMLElement.prototype.animate = () => animacaoFalsa;
  janela.Element.prototype.animate = () => animacaoFalsa;
  janela.Element.prototype.getAnimations = () => [];
  janela.setInterval = () => 0;
  janela.clearInterval = () => {};
  globalThis.window = janela;
  globalThis.self = janela;
  globalThis.setInterval = janela.setInterval;
  globalThis.clearInterval = janela.clearInterval;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  nomes.forEach((nome) => {
    if (janela[nome] === undefined) return;
    try {
      Object.defineProperty(globalThis, nome, {
        value: janela[nome],
        configurable: true,
        writable: true,
      });
    } catch {
      try {
        globalThis[nome] = janela[nome];
      } catch {
        return;
      }
    }
  });
  janela.matchMedia = (consulta) => ({
    matches: String(consulta).includes('prefers-reduced-motion'),
    media: String(consulta),
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  });
  let encerrado = false;
  const quadro = (callback) => {
    if (encerrado) return 0;
    return setTimeout(() => {
      if (!encerrado) callback(Date.now());
    }, 16);
  };
  janela.requestAnimationFrame = quadro;
  janela.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.matchMedia = janela.matchMedia;
  globalThis.requestAnimationFrame = quadro;
  globalThis.cancelAnimationFrame = janela.cancelAnimationFrame;
  janela.document.body.innerHTML = '<div id="root"></div>';
  return {
    encerrar() {
      encerrado = true;
      janela.close();
    },
  };
}

function criarApi() {
  const estado = {
    treino: treinoInicial(),
    execucao: sessaoInicial(),
    falharSalvar: false,
    salvamentos: [],
    chamadas: [],
  };
  globalThis.fetch = async (url, options = {}) => {
    const alvo = new URL(String(url), 'http://localhost:3000');
    const caminho = alvo.pathname;
    const metodo = String(options.method || 'GET').toUpperCase();
    estado.chamadas.push(`${metodo} ${caminho}`);
    const corpo = options.body ? JSON.parse(options.body) : null;
    if (caminho.endsWith('/progresso')) {
      return json({ success: true, data: {} });
    }
    if (caminho.endsWith('/execucao/controle') && metodo === 'POST') {
      aplicarControle(estado.execucao, corpo || {});
      return json({ success: true, data: copiar(estado.execucao) });
    }
    if (caminho.endsWith('/execucao') && metodo === 'PUT') {
      if (estado.falharSalvar) return json({ error: 'falha' }, 500);
      mesclarExecucao(estado.execucao, corpo || {});
      estado.salvamentos.push(copiar(corpo));
      return json({ success: true, data: copiar(estado.execucao) });
    }
    if (caminho.endsWith('/execucao') && metodo === 'GET') {
      return json({ success: true, data: copiar(estado.execucao) });
    }
    if (caminho.endsWith(`/workouts/${ID}`) && metodo === 'GET') {
      return json({ success: true, data: copiar(estado.treino) });
    }
    return json({ error: `rota não simulada: ${metodo} ${caminho}` }, 404);
  };
  return estado;
}

function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function mesclarExecucao(execucao, corpo) {
  const enviados = Array.isArray(corpo.exercicios) ? corpo.exercicios : [];
  const atuais = Array.isArray(execucao.exercicios) ? execucao.exercicios.map((item) => ({ ...item })) : [];
  enviados.forEach((item) => {
    const series = Array.isArray(item.series)
      ? item.series.map((serie) => ({
          numero: serie.numero,
          carga: serie.carga,
          repeticoes: serie.repeticoes,
          rir: serie.rir ?? null,
          concluida: Boolean(serie.concluida),
        }))
      : [];
    const posicao = atuais.findIndex((entrada) => entrada.uid === item.uid);
    if (posicao >= 0) {
      const anterior = atuais[posicao];
      atuais[posicao] = {
        ...anterior,
        series,
        aquecimento: item.aquecimento !== undefined ? item.aquecimento : anterior.aquecimento,
      };
    } else {
      atuais.push({ uid: item.uid, series, aquecimento: item.aquecimento });
    }
  });
  execucao.exercicios = atuais;
}

function aplicarControle(execucao, corpo) {
  if (corpo.acao === 'descanso') {
    execucao.descansoSegundos = corpo.descansoSegundos;
    execucao.descansoRotulo = corpo.descansoRotulo;
    execucao.descansoUid = corpo.descansoUid;
    execucao.descansoSerie = corpo.descansoSerie;
    execucao.descansoTerminaEm = new Date(Date.now() + Number(corpo.descansoSegundos) * 1000).toISOString();
  }
  if (corpo.acao === 'pular_descanso') {
    execucao.descansoTerminaEm = null;
    if (execucao.descansoUid) {
      execucao.exercicioAtualUid = execucao.descansoUid;
      execucao.serieAtual = execucao.descansoSerie;
    }
  }
  if (corpo.acao === 'posicao') {
    if (corpo.exercicioAtualUid) execucao.exercicioAtualUid = corpo.exercicioAtualUid;
    if (corpo.serieAtual) execucao.serieAtual = corpo.serieAtual;
    if (Array.isArray(corpo.pulados)) execucao.pulados = corpo.pulados;
  }
  if (corpo.acao === 'pausar') execucao.status = 'pausado';
  if (corpo.acao === 'retomar' || corpo.acao === 'iniciar') {
    execucao.status = 'em_andamento';
    execucao.retomadoEm = new Date().toISOString();
    if (corpo.acao === 'iniciar') execucao.iniciadoEm = execucao.retomadoEm;
  }
}

function documento() {
  return globalThis.window.document;
}

function texto() {
  return documento().body.textContent.replace(/\s+/g, ' ');
}

function botao(rotulo) {
  return [...documento().querySelectorAll('button')].find((item) =>
    item.textContent.replace(/\s+/g, ' ').includes(rotulo),
  );
}

function campo(rotulo) {
  return documento().querySelector(`input[aria-label="${rotulo}"]`);
}

function pausa(ms) {
  return new Promise((resolver) => {
    setTimeout(resolver, ms);
  });
}

async function esperar(act, predicado, mensagem) {
  const limite = Date.now() + 5000;
  while (Date.now() < limite) {
    await act(async () => {
      await pausa(30);
    });
    if (predicado()) return;
  }
  throw new Error(`${mensagem}\n${texto()}\n${(globalThis.__estado?.chamadas || []).join(' | ')}`);
}

async function digitar(entrada, valor) {
  entrada.focus();
  entrada.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }));
  const definir = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  definir.call(entrada, valor);
  entrada.dispatchEvent(new window.InputEvent('input', { bubbles: true, data: valor }));
  await pausa(20);
}

async function sairDoCampo(entrada) {
  entrada.blur();
  entrada.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }));
  await pausa(20);
}

async function clicar(rotulo) {
  const alvo = botao(rotulo);
  assert.ok(alvo, `botão ausente: ${rotulo}; tela: ${texto()}`);
  alvo.click();
  await pausa(20);
}

test('a próxima série herda carga e repetições sem recarregar a página', { timeout: 60000 }, async () => {
  const erroOriginal = console.error;
  console.error = (...args) => {
    const mensagem = args.map((item) => String(item)).join(' ');
    if (mensagem.includes('not wrapped in act')) return;
    erroOriginal(...args);
  };
  const ambiente = instalarDom();
  const estado = criarApi();
  globalThis.__estado = estado;
  const pasta = mkdtempSync(path.join(tmpdir(), 'hg-exec-'));
  const arquivo = path.join(pasta, 'entrada.mjs');
  let raiz;
  try {
    await esbuild.build({
      absWorkingDir: process.cwd(),
      stdin: {
        sourcefile: 'entrada.jsx',
        resolveDir: path.resolve('src/components'),
        loader: 'jsx',
        contents: `
          import { act, Component, createElement } from 'react';
          import { createRoot } from 'react-dom/client';
          import { MemoryRouter, Route, Routes } from 'react-router-dom';
          import ExecucaoTreinoPage from './ExecucaoTreinoPage.jsx';
          export { act };
          class Limite extends Component {
            constructor(props) {
              super(props);
              this.state = { erro: null };
            }
            static getDerivedStateFromError(erro) {
              return { erro };
            }
            render() {
              if (this.state.erro) return createElement('pre', null, String(this.state.erro && this.state.erro.stack || this.state.erro));
              return this.props.children;
            }
          }
          export function renderizar(id) {
            const root = createRoot(window.document.getElementById('root'));
            root.render(createElement(Limite, null,
              createElement(MemoryRouter, { initialEntries: ['/treino/' + id + '/executar'] },
                createElement(Routes, null,
                  createElement(Route, { path: '/treino/:id/executar', element: createElement(ExecucaoTreinoPage) })
                )
              )
            ));
            return root;
          }
        `,
      },
      bundle: true,
      format: 'esm',
      platform: 'browser',
      outfile: arquivo,
      jsx: 'automatic',
      define: {
        'import.meta.env.VITE_API_URL': 'undefined',
        'process.env.NODE_ENV': '"test"',
      },
    });
    const pagina = await import(pathToFileURL(arquivo).href);
    const { act, renderizar } = pagina;

    const montar = async (serie = 'Série 1 de 3') => {
      if (raiz) {
        const atual = raiz;
        raiz = null;
        try {
          atual.unmount();
        } catch (erro) {
          if (erro?.name !== 'AbortError') throw erro;
        }
      }
      documento().body.innerHTML = '<div id="root"></div>';
      raiz = renderizar(ID);
      await esperar(
        act,
        () => texto().includes('Leg Press') && texto().includes(serie),
        `${serie} não abriu`,
      );
    };

    estado.falharSalvar = true;
    await montar();
    await digitar(campo('Carga utilizada'), '100');
    await digitar(campo('Repetições realizadas'), '10');
    await clicar('CONCLUIR SÉRIE');
    await esperar(act, () => texto().includes('Não foi possível salvar esta série'), 'a falha de salvamento não apareceu');
    assert.equal(texto().includes('Série 1 de 3'), true);
    assert.equal(campo('Carga utilizada').value, '100');
    assert.equal(estado.execucao.exercicios.length, 0);

    estado.falharSalvar = false;
    await clicar('CONCLUIR SÉRIE');
    await esperar(act, () => texto().includes('DESCANSO'), 'o descanso não começou');
    const serie1 = estado.execucao.exercicios.find((item) => item.uid === 'leg')?.series?.find((item) => item.numero === 1);
    assert.equal(serie1?.concluida, true);
    assert.equal(serie1?.carga, 100);
    assert.equal(serie1?.repeticoes, 10);
    await clicar('PULAR DESCANSO');
    await esperar(act, () => texto().includes('Série 2 de 3') && !texto().includes('DESCANSO'), 'a série 2 não abriu');
    assert.equal(campo('Carga utilizada').value, '100');
    assert.equal(campo('Repetições realizadas').value, '10');
    assert.equal(texto().includes('Série 2 de 3 · concluída'), false);
    assert.equal(botao('CONCLUIR SÉRIE') != null, true);

    const carga2 = campo('Carga utilizada');
    carga2.focus();
    carga2.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }));
    await pausa(20);
    assert.equal(campo('Carga utilizada').value, '');
    await sairDoCampo(campo('Carga utilizada'));
    assert.equal(campo('Carga utilizada').value, '100');

    await digitar(campo('Carga utilizada'), '110');
    await digitar(campo('Repetições realizadas'), '8');
    await sairDoCampo(campo('Carga utilizada'));
    await sairDoCampo(campo('Repetições realizadas'));
    await clicar('CONCLUIR SÉRIE');
    await esperar(act, () => texto().includes('DESCANSO'), 'o segundo descanso não começou');
    await clicar('PULAR DESCANSO');
    await esperar(act, () => texto().includes('Série 3 de 3') && !texto().includes('DESCANSO'), 'a série 3 não abriu');
    assert.equal(campo('Carga utilizada').value, '110');
    assert.equal(campo('Repetições realizadas').value, '8');
    assert.equal(texto().includes('Série 3 de 3 · concluída'), false);

    await montar('Série 3 de 3');
    assert.equal(campo('Carga utilizada').value, '110');
    assert.equal(campo('Repetições realizadas').value, '8');
    assert.equal(texto().includes('Leg Press'), true);
    assert.equal(texto().includes('Série 3 de 3'), true);

    await clicar('Pular exercício');
    await clicar('Confirmar');
    await esperar(act, () => texto().includes('Remada') && texto().includes('Série 1 de 3'), 'a remada não abriu');
    assert.equal(campo('Carga utilizada').value, '');
    assert.equal(campo('Repetições realizadas').value, '');
    const remada = estado.execucao.exercicios.find((item) => item.uid === 'remada');
    assert.equal(remada, undefined);
  } finally {
    try {
      if (raiz) raiz.unmount();
    } catch (erro) {
      if (erro?.name !== 'AbortError') throw erro;
    }
    rmSync(pasta, { recursive: true, force: true });
    ambiente.encerrar();
    await esbuild.stop();
    console.error = erroOriginal;
    process._getActiveHandles().forEach((item) => {
      if (typeof item.unref === 'function') item.unref();
    });
  }
});
