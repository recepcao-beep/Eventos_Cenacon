export type SituacaoApto = "pendente" | "alocado" | "nao_participa" | "conferir";

export interface Hospede {
  nome: string;
  titular: boolean;
}

export interface Apartamento {
  numero: string;
  global?: string | undefined;
  hospedes: Hospede[];
  situacao: SituacaoApto;
  observacao?: string | undefined;
  /** Adultos conforme a coluna PAX do relatório (1º termo). */
  adultos?: number | undefined;
  /** Crianças conforme a coluna PAX do relatório (2º termo). */
  criancas?: number | undefined;
}

/** Pessoas do apartamento: PAX (adultos + crianças) quando houver, senão a lista de hóspedes. */
export function pessoasDoApto(a: Apartamento): number {
  const pax = (a.adultos ?? 0) + (a.criancas ?? 0);
  return pax > 0 ? pax : a.hospedes.length;
}

export type FormaMesa = "redonda" | "retangular";

export interface Mesa {
  id: string;
  numero: number;
  forma: FormaMesa;
  x: number;
  y: number;
  rot: number;
  cadeiras: number;
  bloqueada: boolean;
  /** Raio em px do mapa (mesa redonda). */
  raio?: number | undefined;
  /** Largura em px do mapa (mesa retangular). */
  w?: number | undefined;
  /** Altura em px do mapa (mesa retangular). */
  h?: number | undefined;
}

export type TipoElemento =
  | "palco"
  | "buffet"
  | "bar"
  | "banheiro"
  | "entrada"
  | "saida"
  | "escada"
  | "divisoria"
  | "texto"
  | "imagem";

export interface Elemento {
  id: string;
  tipo: TipoElemento;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  texto: string;
  travado: boolean;
  /** Identificador da imagem enviada (elementos do tipo "imagem"). */
  imagemId?: string | undefined;
  /** Opacidade de 0 a 1 (elementos do tipo "imagem"). */
  opacidade?: number | undefined;
}

export interface CadeiraExtra {
  apartamento: string;
  mesaId: string;
  quantidade: number;
  /** Ausente nas reservas antigas, quando só existia cadeira comum. */
  tipo?: "cadeira" | "cadeirao" | undefined;
}

export interface Reserva {
  id: string;
  codigo: string;
  mesaIds: string[];
  apartamentos: string[];
  responsavel: string;
  pessoas: number;
  criadoEm: string;
  impressoes: number;
  observacao?: string;
  cadeirasExtras?: CadeiraExtra[];
}

export interface Evento {
  id: string;
  nome: string;
  data: string;
  hora: string;
  salao: string;
  criadoEm: string;
  encerrado: boolean;
}

export type ModoEncaixe = "centro" | "intersecao";

export interface CoresMesa {
  disponivel: string;
  reservada: string;
  indisponivel: string;
  atencao: string;
}

/** Tema visual do mapa: "escuro" (operacional) ou "classico" (creme/verde/dourado). */
export type TemaMapa = "escuro" | "classico";

export interface PontoRota { x: number; y: number; andar: 0 | 1; }
export interface ConfigRotas { entrada: {x:number;y:number}; limiteMezanino: number; folga: number; }

export interface ConfigSalao {
  largura: number;
  altura: number;
  corFundo: string;
  corGrade: string;
  cores: CoresMesa;
  snapModo: ModoEncaixe;
  tema: TemaMapa;
  opacidadePlanta: number;
}

/** Configuração parcial: qualquer campo (inclusive cores avulsas) pode faltar. */
export type ConfigSalaoParcial = Partial<Omit<ConfigSalao, "cores">> & {
  cores?: Partial<CoresMesa> | undefined;
};

/** Aparência editável do ticket térmico. */
export interface ConfigTicket {
  /** Família de fonte usada na impressão. */
  fonte: string;
  /** Largura do papel em milímetros (80 ou 58). */
  larguraMm: number;
  /** Tamanho do texto do corpo, em px. */
  tamanhoTexto: number;
  /** Tamanho do cabeçalho (nome do hotel/evento), em px. */
  tamanhoTitulo: number;
  /** Tamanho do número da mesa, em px. */
  tamanhoMesa: number;
  /** Espaçamento entre linhas. */
  entrelinha: number;
  /** Negrito em todo o ticket. */
  negrito: boolean;
  /** Espessura extra do traço das letras (0 a 0.6 px) para impressão mais escura. */
  robustez: number;
  alinhamentoCabecalho: "left" | "center" | "right";
  alinhamentoCorpo: "left" | "center" | "right";
  /** Posição do QR Code em relação aos dados da reserva. */
  qrPosicao: "acima" | "abaixo" | "oculto";
  qrAlinhamento: "left" | "center" | "right";
  /** Tamanho do QR Code em milímetros. */
  qrTamanhoMm: number;
  tituloTopo: string;
  subtituloTopo: string;
  textoQr: string;
  textoRodape: string;
}

export type ConfigTicketParcial = Partial<ConfigTicket>;

export const FONTES_TICKET = [
  { id: '"Courier New", monospace', nome: "Courier (matricial)" },
  { id: '"Arial Black", Arial, sans-serif', nome: "Arial Black (bem forte)" },
  { id: "Arial, Helvetica, sans-serif", nome: "Arial" },
  { id: '"Verdana", sans-serif', nome: "Verdana" },
  { id: '"Georgia", serif', nome: "Georgia (serifada)" },
  { id: '"Impact", sans-serif', nome: "Impact" },
] as const;

export const TICKET_PADRAO: ConfigTicket = {
  fonte: "Arial, Helvetica, sans-serif",
  larguraMm: 80,
  tamanhoTexto: 15,
  tamanhoTitulo: 19,
  tamanhoMesa: 62,
  entrelinha: 1.45,
  negrito: true,
  robustez: 0.35,
  alinhamentoCabecalho: "center",
  alinhamentoCorpo: "left",
  qrPosicao: "abaixo",
  qrAlinhamento: "center",
  qrTamanhoMm: 42,
  tituloTopo: "HOTEL VILLAGE INN",
  subtituloTopo: "All Inclusive Poços de Caldas",
  textoQr: "Para mais informações escaneie o QRCODE:",
  textoRodape: "Apresente este ticket na entrada do salão. Boa ceia!",
};

export function configTicket(parcial?: ConfigTicketParcial | undefined): ConfigTicket {
  return { ...TICKET_PADRAO, ...(parcial ?? {}) };
}

export interface DadosEvento {
  evento: Evento;
  apartamentos: Apartamento[];
  mesas: Mesa[];
  elementos: Elemento[];
  reservas: Reserva[];
  config?: ConfigSalaoParcial | undefined;
  ticket?: ConfigTicketParcial | undefined;
  rotas?: ConfigRotas;
}


export interface EstadoApp {
  hidratado: boolean;
  eventos: DadosEvento[];
  eventoAtivoId: string | null;
  ultimoTicketId: string | null;
}

export const CORES_STATUS = {
  disponivel: "#22c55e",
  reservada: "#dc2626",
  indisponivel: "#6b7280",
  atencao: "#f97316",
} as const;

/** Paleta e traços de cada tema visual. */
export interface PaletaTema {
  corFundo: string;
  corGrade: string;
  cores: CoresMesa;
  /** Cor dos desenhos (palco, buffet, escadas…). */
  traco: string;
  /** Cor de textos decorativos e molduras. */
  ouro: string;
  tinta: string;
  numeroMesa: string;
}

export const TEMAS: Record<TemaMapa, PaletaTema> = {
  escuro: {
    corFundo: "#0a0a0a",
    corGrade: "#1b1f24",
    cores: { ...CORES_STATUS },
    traco: "#ffffff",
    ouro: "#fbbf24",
    tinta: "#f1f5f9",
    numeroMesa: "#ffffff",
  },
  classico: {
    corFundo: "#f6f0e2",
    corGrade: "#e2d7bf",
    cores: {
      disponivel: "#14532d",
      reservada: "#dc2626",
      indisponivel: "#8a8477",
      atencao: "#ea580c",
    },
    traco: "#8a6d3b",
    ouro: "#b08d4f",
    tinta: "#25402f",
    numeroMesa: "#ffffff",
  },
};

export const CONFIG_PADRAO: ConfigSalao = {
  largura: 5000,
  altura: 2600,
  corFundo: TEMAS.escuro.corFundo,
  corGrade: TEMAS.escuro.corGrade,
  cores: { ...CORES_STATUS },
  snapModo: "intersecao",
  tema: "escuro",
  opacidadePlanta: 0.22,
};

/** Configuração completa do salão, preenchendo o que ainda não foi personalizado. */
export function configSalao(parcial?: ConfigSalaoParcial | undefined): ConfigSalao {
  const tema: TemaMapa = parcial?.tema ?? CONFIG_PADRAO.tema;
  const base = TEMAS[tema];
  const cores = { ...base.cores, ...(parcial?.cores ?? {}), reservada: CORES_STATUS.reservada };
  // Salões salvos antes tinham "atenção" no mesmo vermelho de "reservada": não dava para distinguir.
  if (["#dc2626", "#b91c1c"].includes(cores.atencao.toLowerCase())) cores.atencao = base.cores.atencao;
  return {
    ...CONFIG_PADRAO,
    corFundo: base.corFundo,
    corGrade: base.corGrade,
    ...(parcial ?? {}),
    tema,
    cores,
  };

}

/** Configuração pronta para aplicar um tema (sobrescreve as cores personalizadas). */
export function preajusteTema(tema: TemaMapa): ConfigSalaoParcial {
  const p = TEMAS[tema];
  return { tema, corFundo: p.corFundo, corGrade: p.corGrade, cores: { ...p.cores } };
}

/** "2026-12-24" e "20:00" viram "24 de dezembro, 20h". */
export function quando(e: Pick<Evento, "data" | "hora">): string {
  const [ano, mes, dia] = e.data.split("-").map(Number);
  if (!ano || !mes || !dia) return e.data;
  const data = new Date(ano, mes - 1, dia).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
  });
  const [h, m] = (e.hora ?? "").split(":");
  return h ? `${data}, ${Number(h)}h${m && m !== "00" ? m : ""}` : data;
}
