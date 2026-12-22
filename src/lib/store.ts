import { useSyncExternalStore } from "react";
import type {
  Apartamento,
  CadeiraExtra,
  ConfigRotas,
  ConfigSalaoParcial,
  ConfigTicketParcial,
  DadosEvento,
  Elemento,
  EstadoApp,
  Evento,
  Mesa,
  Reserva,
  TipoElemento,
} from "./tipos";
import { configSalao, pessoasDoApto } from "./tipos";
import { apartamentosExemplo, mapaPadrao } from "./dadosExemplo";
import { listarImagens, restaurarImagens, obterImagem } from "./imagens";
import { limparCacheImagens } from "./imagens";
import { configurarNuvem, enviarAlteracao, exigirEdicao, modoNuvem } from "./nuvem";

const CHAVE = "ceia-village-inn:v1";
const CANAL = "ceia-village-inn";

const ESTADO_INICIAL: EstadoApp = {
  hidratado: false,
  eventos: [],
  eventoAtivoId: null,
  ultimoTicketId: null,
};

let estado: EstadoApp = ESTADO_INICIAL;
const ouvintes = new Set<() => void>();
let canal: BroadcastChannel | null = null;

function notificar() {
  for (const l of ouvintes) l();
}

function gravar() {
  if (modoNuvem()) return;
  try {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        eventos: estado.eventos,
        eventoAtivoId: estado.eventoAtivoId,
        ultimoTicketId: estado.ultimoTicketId,
      }),
    );
    canal?.postMessage({ tipo: "atualizado" });
  } catch {
    /* ignora */
  }
}

let tarefaGravacao: ReturnType<typeof setTimeout> | null = null;

/** Grava imediatamente qualquer alteração pendente. */
export function salvarAgora() {
  if (tarefaGravacao) {
    clearTimeout(tarefaGravacao);
    tarefaGravacao = null;
  }
  gravar();
}

/**
 * Agrupa gravações e mensagens entre abas em uma janela curta:
 * durante arrasto contínuo isso evita centenas de escritas por segundo.
 */
function persistir() {
  if (typeof window === "undefined") {
    gravar();
    return;
  }
  if (tarefaGravacao) return;
  tarefaGravacao = setTimeout(() => {
    tarefaGravacao = null;
    gravar();
  }, 180);
}

function ler(): Omit<EstadoApp, "hidratado"> {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return { eventos: [], eventoAtivoId: null, ultimoTicketId: null };
    const dados = JSON.parse(bruto) as Omit<EstadoApp, "hidratado">;
    return {
      eventos: dados.eventos ?? [],
      eventoAtivoId: dados.eventoAtivoId ?? null,
      ultimoTicketId: dados.ultimoTicketId ?? null,
    };
  } catch {
    return { eventos: [], eventoAtivoId: null, ultimoTicketId: null };
  }
}

export function hidratar() {
  if (modoNuvem()) return;
  if (typeof window === "undefined" || estado.hidratado) return;
  estado = { hidratado: true, ...ler() };
  if (!canal && "BroadcastChannel" in window) {
    canal = new BroadcastChannel(CANAL);
    canal.onmessage = () => {
      if (modoNuvem()) return;
      estado = { hidratado: true, ...ler() };
      notificar();
    };
  }
  window.addEventListener("storage", (e) => {
    if (modoNuvem()) return;
    if (e.key === CHAVE) {
      estado = { hidratado: true, ...ler() };
      notificar();
    }
  });
  window.addEventListener("pagehide", salvarAgora);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") salvarAgora();
  });
  notificar();
}

function definir(fn: (e: EstadoApp) => EstadoApp) {
  const proximo = fn(estado);
  if (proximo.eventos !== estado.eventos) {
    exigirEdicao();
    enviarAlteracao(proximo.eventos);
  }
  estado = proximo;
  persistir();
  notificar();
}

function subscribe(cb: () => void) {
  ouvintes.add(cb);
  return () => ouvintes.delete(cb);
}

const getSnapshot = () => estado;
const getServerSnapshot = () => ESTADO_INICIAL;

export function useEstado(): EstadoApp {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useEventoAtivo(): DadosEvento | null {
  const e = useEstado();
  return e.eventos.find((d) => d.evento.id === e.eventoAtivoId) ?? null;
}

const id = () => Math.random().toString(36).slice(2, 10);

function atualizarEvento(eventoId: string, fn: (d: DadosEvento) => DadosEvento) {
  definir((e) => ({
    ...e,
    eventos: e.eventos.map((d) => (d.evento.id === eventoId ? fn(d) : d)),
  }));
}

// ---------- Histórico do editor (desfazer / refazer) ----------

interface Instantaneo {
  mesas: Mesa[];
  elementos: Elemento[];
}

interface Pilha {
  passado: Instantaneo[];
  futuro: Instantaneo[];
  ultimaChave: string | null;
  ultimoTempo: number;
}

const LIMITE_HISTORICO = 60;
const pilhas = new Map<string, Pilha>();

function pilha(eventoId: string): Pilha {
  let p = pilhas.get(eventoId);
  if (!p) {
    p = { passado: [], futuro: [], ultimaChave: null, ultimoTempo: 0 };
    pilhas.set(eventoId, p);
  }
  return p;
}

function instantaneo(eventoId: string): Instantaneo | null {
  const d = estado.eventos.find((x) => x.evento.id === eventoId);
  return d ? { mesas: d.mesas, elementos: d.elementos } : null;
}

/**
 * Guarda o estado do mapa antes de uma alteração.
 * `chave` agrupa ações repetidas (ex.: arrasto contínuo da mesma mesa).
 */
function registrar(eventoId: string, chave?: string) {
  const p = pilha(eventoId);
  const agora = Date.now();
  if (chave && p.ultimaChave === chave && agora - p.ultimoTempo < 1200) {
    p.ultimoTempo = agora;
    return;
  }
  const atual = instantaneo(eventoId);
  if (!atual) return;
  p.passado.push(atual);
  if (p.passado.length > LIMITE_HISTORICO) p.passado.shift();
  p.futuro = [];
  p.ultimaChave = chave ?? null;
  p.ultimoTempo = agora;
}

function aplicarInstantaneo(eventoId: string, snap: Instantaneo) {
  atualizarEvento(eventoId, (d) => ({ ...d, mesas: snap.mesas, elementos: snap.elementos }));
}

export function desfazer(eventoId: string): boolean {
  const p = pilha(eventoId);
  const anterior = p.passado.pop();
  if (!anterior) return false;
  const atual = instantaneo(eventoId);
  if (atual) p.futuro.push(atual);
  p.ultimaChave = null;
  aplicarInstantaneo(eventoId, anterior);
  return true;
}

export function refazer(eventoId: string): boolean {
  const p = pilha(eventoId);
  const proximo = p.futuro.pop();
  if (!proximo) return false;
  const atual = instantaneo(eventoId);
  if (atual) p.passado.push(atual);
  p.ultimaChave = null;
  aplicarInstantaneo(eventoId, proximo);
  return true;
}

export function limparHistorico(eventoId: string) {
  pilhas.delete(eventoId);
}

/** Quantidade de ações disponíveis para desfazer e refazer. */
export function useHistorico(eventoId: string | null) {
  const chave = useSyncExternalStore(
    subscribe,
    () => {
      if (!eventoId) return "0:0";
      const p = pilhas.get(eventoId);
      return `${p?.passado.length ?? 0}:${p?.futuro.length ?? 0}`;
    },
    () => "0:0",
  );
  const [passado, futuro] = chave.split(":").map(Number);
  return { podeDesfazer: (passado ?? 0) > 0, podeRefazer: (futuro ?? 0) > 0 };
}

// ---------- Eventos ----------

export function criarEvento(input: {
  nome: string;
  data: string;
  hora: string;
  salao: string;
  usarMapaPadrao: boolean;
  comExemplo: boolean;
}): string {
  const evento: Evento = {
    id: id(),
    nome: input.nome,
    data: input.data,
    hora: input.hora,
    salao: input.salao,
    criadoEm: new Date().toISOString(),
    encerrado: false,
  };
  const mapa = input.usarMapaPadrao ? mapaPadrao() : { mesas: [], elementos: [] };
  const dados: DadosEvento = {
    evento,
    apartamentos: input.comExemplo ? apartamentosExemplo() : [],
    mesas: mapa.mesas,
    elementos: mapa.elementos,
    reservas: [],
  };
  definir((e) => ({ ...e, eventos: [...e.eventos, dados], eventoAtivoId: evento.id }));
  return evento.id;
}

export function selecionarEvento(eventoId: string) {
  if (modoNuvem()) {
    try {
      localStorage.setItem("cenacon:evento-ativo", eventoId);
    } catch {
      /* A seleção continua em memória. */
    }
  }
  definir((e) => ({ ...e, eventoAtivoId: eventoId }));
}

export function duplicarEvento(eventoId: string) {
  const origem = estado.eventos.find((d) => d.evento.id === eventoId);
  if (!origem) return;
  const novo: DadosEvento = {
    evento: {
      ...origem.evento,
      id: id(),
      nome: `${origem.evento.nome} (cópia)`,
      criadoEm: new Date().toISOString(),
      encerrado: false,
    },
    apartamentos: origem.apartamentos.map((a) => ({ ...a, situacao: "pendente" as const })),
    mesas: origem.mesas.map((m) => ({ ...m })),
    elementos: origem.elementos.map((el) => ({ ...el })),
    reservas: [],
  };
  definir((e) => ({ ...e, eventos: [...e.eventos, novo], eventoAtivoId: novo.evento.id }));
}

export function encerrarEvento(eventoId: string, encerrado = true) {
  atualizarEvento(eventoId, (d) => ({ ...d, evento: { ...d.evento, encerrado } }));
}

export function excluirEvento(eventoId: string) {
  definir((e) => ({
    ...e,
    eventos: e.eventos.filter((d) => d.evento.id !== eventoId),
    eventoAtivoId: e.eventoAtivoId === eventoId ? null : e.eventoAtivoId,
  }));
}

// ---------- Hóspedes / importação ----------

export interface ResultadoMesclagem {
  novos: number;
  atualizados: number;
  ausentes: number;
}

export function mesclarApartamentos(
  eventoId: string,
  importados: Apartamento[],
): ResultadoMesclagem {
  const atual = estado.eventos.find((d) => d.evento.id === eventoId);
  if (!atual) return { novos: 0, atualizados: 0, ausentes: 0 };
  const mapaAtual = new Map(atual.apartamentos.map((a) => [a.numero, a]));
  let novos = 0;
  let atualizados = 0;
  const resultado: Apartamento[] = [];
  const numerosImportados = new Set(importados.map((a) => a.numero));

  for (const imp of importados) {
    const anterior = mapaAtual.get(imp.numero);
    if (anterior) {
      atualizados++;
      resultado.push({
        ...anterior,
        global: imp.global ?? anterior.global,
        hospedes: imp.hospedes,
        situacao: anterior.situacao === "conferir" ? "pendente" : anterior.situacao,
        observacao: undefined,
      });
    } else {
      novos++;
      resultado.push({ ...imp, situacao: "pendente" });
    }
  }

  let ausentes = 0;
  for (const anterior of atual.apartamentos) {
    if (!numerosImportados.has(anterior.numero)) {
      ausentes++;
      resultado.push({
        ...anterior,
        situacao: anterior.situacao === "alocado" ? "alocado" : "conferir",
        observacao: "Não consta na última importação",
      });
    }
  }

  resultado.sort((a, b) => a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
  atualizarEvento(eventoId, (d) => ({ ...d, apartamentos: resultado }));
  return { novos, atualizados, ausentes };
}

/** Cadastra um apartamento manualmente (substitui se o número já existir). */
export function adicionarApartamento(eventoId: string, apto: Apartamento) {
  atualizarEvento(eventoId, (d) => {
    const outros = d.apartamentos.filter((a) => a.numero !== apto.numero);
    const lista = [...outros, apto];
    lista.sort((a, b) => a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
    return { ...d, apartamentos: lista };
  });
}

/** Altera dados de um apartamento (titular, hóspedes, PAX, global, observação). */
export function atualizarApartamento(
  eventoId: string,
  numero: string,
  parcial: Partial<Apartamento>,
) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    apartamentos: d.apartamentos.map((a) => (a.numero === numero ? { ...a, ...parcial } : a)),
  }));
}

/** Troca o número do apartamento sem perder a mesa já reservada para ele. */
export function renomearApartamento(eventoId: string, de: string, para: string) {
  const trocar = (n: string) => (n === de ? para : n);
  atualizarEvento(eventoId, (d) => ({
    ...d,
    apartamentos: d.apartamentos
      .map((a) => (a.numero === de ? { ...a, numero: para } : a))
      .sort((a, b) => a.numero.localeCompare(b.numero, "pt-BR", { numeric: true })),
    reservas: d.reservas.map((r) =>
      r.apartamentos.includes(de)
        ? {
            ...r,
            apartamentos: r.apartamentos.map(trocar),
            cadeirasExtras: (r.cadeirasExtras ?? []).map((e) => ({
              ...e,
              apartamento: trocar(e.apartamento),
            })),
          }
        : r,
    ),
  }));
}

/** Exclui um ou vários apartamentos e limpa as reservas que ficarem vazias. */
export function removerApartamentos(eventoId: string, numeros: string[]) {
  const alvo = new Set(numeros);
  if (alvo.size === 0) return;
  atualizarEvento(eventoId, (d) => ({
    ...d,
    apartamentos: d.apartamentos.filter((a) => !alvo.has(a.numero)),
    reservas: d.reservas
      .map((r) => ({ ...r, apartamentos: r.apartamentos.filter((n) => !alvo.has(n)) }))
      .filter((r) => r.apartamentos.length > 0),
  }));
}

export function definirSituacao(
  eventoId: string,
  numero: string,
  situacao: Apartamento["situacao"],
) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    apartamentos: d.apartamentos.map((a) => (a.numero === numero ? { ...a, situacao } : a)),
  }));
}

// ---------- Mapa ----------

export function adicionarMesa(eventoId: string, parcial?: Partial<Mesa>) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) => {
    const numero = d.mesas.reduce((max, m) => Math.max(max, m.numero), 0) + 1;
    const mesa: Mesa = {
      id: `mesa-${id()}`,
      numero,
      forma: "redonda",
      x: 600,
      y: 420,
      rot: 0,
      cadeiras: 6,
      bloqueada: false,
      ...parcial,
    };
    return { ...d, mesas: [...d.mesas, mesa] };
  });
}

export interface OpcoesBloco {
  linhas: number;
  colunas: number;
  espacoX: number;
  espacoY: number;
  x0: number;
  y0: number;
  cadeiras: number;
  forma: Mesa["forma"];
  numeroInicial: number;
}

/** Gera um bloco de mesas equidistantes alinhado à grade. */
export function adicionarMesasEmGrade(eventoId: string, o: OpcoesBloco): number {
  registrar(eventoId);
  let criadas = 0;
  atualizarEvento(eventoId, (d) => {
    const novas: Mesa[] = [];
    let numero = o.numeroInicial;
    for (let l = 0; l < o.linhas; l++) {
      for (let c = 0; c < o.colunas; c++) {
        novas.push({
          id: `mesa-${id()}`,
          numero,
          forma: o.forma,
          x: Math.round(o.x0 + c * o.espacoX),
          y: Math.round(o.y0 + l * o.espacoY),
          rot: 0,
          cadeiras: o.cadeiras,
          bloqueada: false,
        });
        numero++;
      }
    }
    criadas = novas.length;
    return { ...d, mesas: [...d.mesas, ...novas] };
  });
  return criadas;
}

/** Reposiciona as mesas indicadas em linhas e colunas equidistantes. */
export function alinharMesasEmGrade(
  eventoId: string,
  mesaIds: string[],
  o: { colunas: number; espacoX: number; espacoY: number; x0: number; y0: number },
) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) => {
    const alvo = mesaIds.length ? new Set(mesaIds) : new Set(d.mesas.map((m) => m.id));
    let i = 0;
    return {
      ...d,
      mesas: d.mesas.map((m) => {
        if (!alvo.has(m.id)) return m;
        const linha = Math.floor(i / Math.max(1, o.colunas));
        const coluna = i % Math.max(1, o.colunas);
        i++;
        return {
          ...m,
          x: Math.round(o.x0 + coluna * o.espacoX),
          y: Math.round(o.y0 + linha * o.espacoY),
        };
      }),
    };
  });
}

export function atualizarMesa(
  eventoId: string,
  mesaId: string,
  parcial: Partial<Mesa>,
  chave = `mesa:${mesaId}:${Object.keys(parcial).join(",")}`,
) {
  registrar(eventoId, chave);
  atualizarEvento(eventoId, (d) => ({
    ...d,
    mesas: d.mesas.map((m) => (m.id === mesaId ? { ...m, ...parcial } : m)),
  }));
}

export function duplicarMesa(eventoId: string, mesaId: string) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) => {
    const origem = d.mesas.find((m) => m.id === mesaId);
    if (!origem) return d;
    const numero = d.mesas.reduce((max, m) => Math.max(max, m.numero), 0) + 1;
    const copia: Mesa = {
      ...origem,
      id: `mesa-${id()}`,
      numero,
      x: Math.min(configSalao(d.config).largura - 20, origem.x + 60),
      y: Math.min(configSalao(d.config).altura - 20, origem.y + 60),
      bloqueada: false,
    };
    return { ...d, mesas: [...d.mesas, copia] };
  });
}

export function removerMesa(eventoId: string, mesaId: string) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) =>
    liberarSemReserva({
      ...d,
      mesas: d.mesas.filter((m) => m.id !== mesaId),
      reservas: d.reservas
        .map((r) => ({
          ...r,
          mesaIds: r.mesaIds.filter((x) => x !== mesaId),
          cadeirasExtras: (r.cadeirasExtras ?? []).filter((e) => e.mesaId !== mesaId),
        }))
        .filter((r) => r.mesaIds.length > 0),
    }),
  );
}

const TAMANHO_ELEMENTO: Partial<Record<TipoElemento, { w: number; h: number }>> = {
  palco: { w: 420, h: 160 },
  buffet: { w: 340, h: 140 },
  bar: { w: 220, h: 130 },
  banheiro: { w: 240, h: 120 },
  entrada: { w: 200, h: 100 },
  saida: { w: 200, h: 100 },
  escada: { w: 180, h: 150 },
  divisoria: { w: 18, h: 260 },
  texto: { w: 200, h: 50 },
  imagem: { w: 300, h: 300 },
};

export function adicionarElemento(
  eventoId: string,
  tipo: TipoElemento,
  texto: string,
  parcial?: Partial<Elemento>,
) {
  registrar(eventoId);
  const tam = TAMANHO_ELEMENTO[tipo] ?? { w: 180, h: 55 };
  const el: Elemento = {
    id: `el-${id()}`,
    tipo,
    x: 600,
    y: 200,
    w: tam.w,
    h: tam.h,
    rot: 0,
    texto,
    travado: false,
    ...parcial,
  };
  atualizarEvento(eventoId, (d) => ({ ...d, elementos: [...d.elementos, el] }));
}

export function atualizarElemento(
  eventoId: string,
  elId: string,
  parcial: Partial<Elemento>,
  chave = `el:${elId}:${Object.keys(parcial).join(",")}`,
) {
  registrar(eventoId, chave);
  atualizarEvento(eventoId, (d) => ({
    ...d,
    elementos: d.elementos.map((e) => (e.id === elId ? { ...e, ...parcial } : e)),
  }));
}

export function removerElemento(eventoId: string, elId: string) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) => ({
    ...d,
    elementos: d.elementos.filter((e) => e.id !== elId),
  }));
}

export function aplicarMapaPadrao(eventoId: string) {
  registrar(eventoId);
  const mapa = mapaPadrao();
  atualizarEvento(eventoId, (d) =>
    liberarSemReserva({ ...d, mesas: mapa.mesas, elementos: mapa.elementos, reservas: [] }),
  );
}

/** Dimensões, cores e modo de encaixe do salão. */
export function definirConfig(eventoId: string, parcial: ConfigSalaoParcial) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    config: {
      ...(d.config ?? {}),
      ...parcial,
      ...(parcial.cores ? { cores: { ...(d.config?.cores ?? {}), ...parcial.cores } } : {}),
    },
  }));
}

export function definirRotas(eventoId: string, rotas: ConfigRotas) {
  atualizarEvento(eventoId, (d) => ({ ...d, rotas }));
}

/** Aparência do ticket térmico (fonte, tamanhos, negrito, QR Code…). */
export function definirConfigTicket(eventoId: string, parcial: ConfigTicketParcial) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    ticket: { ...(d.ticket ?? {}), ...parcial },
  }));
}

export function limparMapa(eventoId: string) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) =>
    liberarSemReserva({ ...d, mesas: [], elementos: [], reservas: [] }),
  );
}

// ---------- Reservas ----------

/** Continua do maior número usado: cancelar uma reserva não repete códigos já impressos. */
function proximoCodigo(reservas: Reserva[]) {
  const maior = reservas.reduce((m, r) => Math.max(m, Number(/\d+$/.exec(r.codigo)?.[0] ?? 0)), 0);
  return `CV-${String(maior + 1).padStart(3, "0")}`;
}

/** Devolve a "pendente" os apartamentos que ficaram marcados como alocados sem reserva. */
function liberarSemReserva(d: DadosEvento): DadosEvento {
  const comMesa = new Set(d.reservas.flatMap((r) => r.apartamentos));
  return {
    ...d,
    apartamentos: d.apartamentos.map((a) =>
      a.situacao === "alocado" && !comMesa.has(a.numero) ? { ...a, situacao: "pendente" } : a,
    ),
  };
}

export function criarReserva(
  eventoId: string,
  input: {
    mesaIds: string[];
    apartamentos: string[];
    responsavel: string;
    pessoas: number;
    observacao?: string;
    cadeirasExtras?: CadeiraExtra[];
  },
): Reserva | null {
  const dados = estado.eventos.find((d) => d.evento.id === eventoId);
  if (!dados) return null;
  const ocupadas = new Set(dados.reservas.flatMap((r) => r.mesaIds));
  if (input.mesaIds.some((m) => ocupadas.has(m))) return null;

  const reserva: Reserva = {
    id: id(),
    codigo: proximoCodigo(dados.reservas),
    mesaIds: input.mesaIds,
    apartamentos: input.apartamentos,
    responsavel: input.responsavel,
    pessoas: input.pessoas,
    criadoEm: new Date().toISOString(),
    impressoes: 0,
    observacao: input.observacao?.trim() ?? "",
    cadeirasExtras: normalizarExtras(input.cadeirasExtras ?? [], input.apartamentos, input.mesaIds),
  };
  atualizarEvento(eventoId, (d) => ({
    ...d,
    reservas: [...d.reservas, reserva],
    apartamentos: d.apartamentos.map((a) =>
      input.apartamentos.includes(a.numero) ? { ...a, situacao: "alocado" } : a,
    ),
  }));
  return reserva;
}

export function normalizarExtras(extras: CadeiraExtra[], apartamentos: string[], mesas: string[]) {
  return extras
    .filter(
      (e) =>
        apartamentos.includes(e.apartamento) &&
        mesas.includes(e.mesaId) &&
        Number.isFinite(e.quantidade) &&
        e.quantidade > 0,
    )
    .map((e) => ({ ...e, quantidade: Math.min(30, Math.floor(e.quantidade)) }));
}

export function atualizarDetalhesReserva(
  eventoId: string,
  reservaId: string,
  observacao: string,
  extras: CadeiraExtra[],
) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    reservas: d.reservas.map((r) =>
      r.id === reservaId
        ? {
            ...r,
            observacao: observacao.trim(),
            cadeirasExtras: normalizarExtras(extras, r.apartamentos, r.mesaIds),
          }
        : r,
    ),
  }));
}

export function moverGrupo(
  eventoId: string,
  itens: Array<{ id: string; tipo: "mesa" | "elemento"; x: number; y: number }>,
  primeira: boolean,
) {
  if (primeira) registrar(eventoId);
  const mesas = new Map(itens.filter((i) => i.tipo === "mesa").map((i) => [i.id, i]));
  const elementos = new Map(itens.filter((i) => i.tipo === "elemento").map((i) => [i.id, i]));
  atualizarEvento(eventoId, (d) => ({
    ...d,
    mesas: d.mesas.map((m) => {
      const pos = mesas.get(m.id);
      return pos ? { ...m, x: pos.x, y: pos.y } : m;
    }),
    elementos: d.elementos.map((e) => {
      const pos = elementos.get(e.id);
      return pos && !e.travado ? { ...e, x: pos.x, y: pos.y } : e;
    }),
  }));
}

export function removerElementos(eventoId: string, ids: string[]) {
  registrar(eventoId);
  atualizarEvento(eventoId, (d) => ({
    ...d,
    elementos: d.elementos.filter((e) => !ids.includes(e.id)),
  }));
}

export function cancelarReserva(eventoId: string, reservaId: string) {
  atualizarEvento(eventoId, (d) => {
    const reserva = d.reservas.find((r) => r.id === reservaId);
    if (!reserva) return d;
    return {
      ...d,
      reservas: d.reservas.filter((r) => r.id !== reservaId),
      apartamentos: d.apartamentos.map((a) =>
        reserva.apartamentos.includes(a.numero) ? { ...a, situacao: "pendente" } : a,
      ),
    };
  });
}

export function registrarImpressao(eventoId: string, reservaId: string) {
  atualizarEvento(eventoId, (d) => ({
    ...d,
    reservas: d.reservas.map((r) =>
      r.id === reservaId ? { ...r, impressoes: r.impressoes + 1 } : r,
    ),
  }));
  definir((e) => ({ ...e, ultimoTicketId: reservaId }));
}

// ---------- Cópia de segurança ----------

export async function exportarBackup(): Promise<string> {
  const imagens = await listarImagens();
  for (const d of estado.eventos)
    for (const el of d.elementos) {
      if (el.imagemId) {
        const valor = await obterImagem(el.imagemId);
        if (valor) imagens[el.imagemId] = valor;
      }
    }
  return JSON.stringify(
    { eventos: estado.eventos, eventoAtivoId: estado.eventoAtivoId, imagens },
    null,
    2,
  );
}

export async function importarBackup(json: string): Promise<boolean> {
  try {
    exigirEdicao();
    const dados = JSON.parse(json) as {
      eventos: DadosEvento[];
      eventoAtivoId: string | null;
      imagens?: Record<string, string>;
    };
    if (!Array.isArray(dados.eventos)) return false;
    if (dados.imagens) await restaurarImagens(dados.imagens);
    definir((e) => ({
      ...e,
      eventos: dados.eventos,
      eventoAtivoId: dados.eventoAtivoId ?? dados.eventos[0]?.evento.id ?? null,
    }));
    return true;
  } catch {
    return false;
  }
}

// ---------- Indicadores ----------

export function indicadores(d: DadosEvento | null) {
  if (!d) {
    return {
      apartamentos: 0,
      hospedes: 0,
      aptosAlocados: 0,
      aptosPendentes: 0,
      hospedesAlocados: 0,
      hospedesPendentes: 0,
      mesasTotal: 0,
      mesasDisponiveis: 0,
      mesasReservadas: 0,
      mesasBloqueadas: 0,
      lugaresOciosos: 0,
      capacidadeTotal: 0,
    };
  }
  const reservadas = new Set(d.reservas.flatMap((r) => r.mesaIds));
  const pessoas = (a: Apartamento) => pessoasDoApto(a);
  const alocados = d.apartamentos.filter((a) => a.situacao === "alocado");
  const pendentes = d.apartamentos.filter(
    (a) => a.situacao === "pendente" || a.situacao === "conferir",
  );
  const extras = d.reservas.reduce(
    (s, r) => s + (r.cadeirasExtras ?? []).reduce((n, e) => n + e.quantidade, 0),
    0,
  );
  const capacidadeReservada = d.mesas
    .filter((m) => reservadas.has(m.id))
    .reduce((s, m) => s + m.cadeiras, 0);
  const hospedesAlocados = d.reservas.reduce((s, r) => s + r.pessoas, 0);
  return {
    apartamentos: d.apartamentos.length,
    hospedes: d.apartamentos.reduce((s, a) => s + pessoas(a), 0),
    aptosAlocados: alocados.length,
    aptosPendentes: pendentes.length,
    hospedesAlocados,
    hospedesPendentes: pendentes.reduce((s, a) => s + pessoas(a), 0),
    mesasTotal: d.mesas.length,
    mesasDisponiveis: d.mesas.filter((m) => !m.bloqueada && !reservadas.has(m.id)).length,
    mesasReservadas: reservadas.size,
    mesasBloqueadas: d.mesas.filter((m) => m.bloqueada && !reservadas.has(m.id)).length,
    lugaresOciosos: Math.max(0, capacidadeReservada + extras - hospedesAlocados),
    capacidadeTotal: d.mesas.reduce((s, m) => s + m.cadeiras, 0) + extras,
  };
}

export type StatusMesa = "disponivel" | "reservada" | "indisponivel" | "atencao";

/** Situação e cadeiras extras de todas as mesas, em uma única passada pelas reservas. */
export function situacaoDasMesas(d: Pick<DadosEvento, "mesas" | "reservas">) {
  const cadeiras = new Map(d.mesas.map((m) => [m.id, m.cadeiras]));
  const situacao = new Map<string, { status: StatusMesa; extras: number }>();
  for (const m of d.mesas)
    situacao.set(m.id, { status: m.bloqueada ? "indisponivel" : "disponivel", extras: 0 });
  const ocupadas = new Set<string>();
  for (const r of d.reservas) {
    const extras = r.cadeirasExtras ?? [];
    const lugares =
      r.mesaIds.reduce((s, id) => s + (cadeiras.get(id) ?? 0), 0) +
      extras.reduce((s, e) => s + e.quantidade, 0);
    for (const id of r.mesaIds) {
      const mesa = situacao.get(id);
      if (!mesa) continue;
      mesa.status = ocupadas.has(id) || r.pessoas > lugares ? "atencao" : "reservada";
      ocupadas.add(id);
    }
    for (const e of extras) {
      const mesa = situacao.get(e.mesaId);
      if (mesa) mesa.extras += e.quantidade;
    }
  }
  return situacao;
}

/** Quantas mesas há em cada situação. */
export function contarMesas(situacao: ReturnType<typeof situacaoDasMesas>) {
  const total = { disponivel: 0, reservada: 0, indisponivel: 0, atencao: 0 };
  for (const { status } of situacao.values()) total[status]++;
  return total;
}

configurarNuvem({
  receber: (eventos) => {
    pilhas.clear();
    let preferido = estado.eventoAtivoId;
    if (!preferido) {
      try {
        preferido = localStorage.getItem("cenacon:evento-ativo");
      } catch {
        /* Usa o primeiro evento disponível. */
      }
    }
    estado = {
      hidratado: true,
      eventos,
      eventoAtivoId: eventos.some((d) => d.evento.id === preferido)
        ? preferido
        : (eventos[0]?.evento.id ?? null),
      ultimoTicketId: null,
    };
    notificar();
  },
  limpar: () => {
    estado = { ...ESTADO_INICIAL };
    pilhas.clear();
    notificar();
  },
  local: () => {
    estado = { ...ESTADO_INICIAL };
    hidratar();
  },
  eventosLocais: () => ler().eventos,
  imagensLocais: listarImagens,
  limparImagens: limparCacheImagens,
});
