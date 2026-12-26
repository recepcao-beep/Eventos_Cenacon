import type { CadeiraExtra, DadosEvento, Reserva } from "./tipos";
import { configRotas } from "./rotas";
import { normalizar } from "./utils";

export type Local = "mezanino" | "salao";
export type OrdemPedidos = "mesa" | "quarto" | "quantidade";

/** O que a equipe precisa levar a uma mesa. */
export interface PedidoMesa {
  chave: string;
  reserva: Reserva;
  /** Mais de uma mesa só quando a observação não diz em qual delas fica o pedido. */
  mesas: number[];
  local: Local | "ambos";
  quartos: string[];
  cadeiras: number;
  cadeiroes: number;
  /** Escrito na observação, mas não lançado com quantidade: precisa de conferência. */
  anotado: { cadeira: boolean; cadeirao: boolean };
}

export const ehCadeirao = (e: Pick<CadeiraExtra, "tipo">) => e.tipo === "cadeirao";

/** "1 cadeira extra", "2 cadeirões". */
export function descreverExtra(e: Pick<CadeiraExtra, "tipo" | "quantidade">) {
  const um = e.quantidade === 1;
  return `${e.quantidade} ${ehCadeirao(e) ? (um ? "cadeirão" : "cadeirões") : um ? "cadeira extra" : "cadeiras extras"}`;
}

export function lerObservacao(texto: string | undefined) {
  const t = normalizar(texto ?? "");
  return {
    cadeirao: /cadeir(ao|oes|inha)/.test(t),
    // Cadeirante e cadeira de rodas não são pedidos de cadeira a mais.
    cadeira: /\bcadeiras?\b(?!\s+(de\s+)?(rodas?|crianca|bebe|alta))/.test(t),
  };
}

export function pedidosPorMesa(d: DadosEvento): PedidoMesa[] {
  const mesas = new Map(d.mesas.map((m) => [m.id, m]));
  const limite = configRotas(d).limiteMezanino;
  const pedidos: PedidoMesa[] = [];

  for (const r of d.reservas) {
    const extras = r.cadeirasExtras ?? [];
    const nota = lerObservacao(r.observacao);
    const anotado = {
      cadeirao: nota.cadeirao && !extras.some(ehCadeirao),
      cadeira: nota.cadeira && !extras.some((e) => !ehCadeirao(e)),
    };
    const novo = (ids: string[], quartos: string[]): PedidoMesa => {
      const doPedido = ids.flatMap((id) => mesas.get(id) ?? []);
      const locais = new Set(doPedido.map((m) => (m.x < limite ? "mezanino" : "salao")));
      return {
        chave: `${r.id}:${ids.join("+")}`,
        reserva: r,
        mesas: doPedido.map((m) => m.numero).sort((a, b) => a - b),
        local: locais.size > 1 ? "ambos" : locais.has("mezanino") ? "mezanino" : "salao",
        quartos,
        cadeiras: 0,
        cadeiroes: 0,
        anotado: { cadeira: false, cadeirao: false },
      };
    };

    const daReserva = new Map<string, PedidoMesa>();
    for (const e of extras) {
      const p = daReserva.get(e.mesaId) ?? novo([e.mesaId], []);
      if (!p.quartos.includes(e.apartamento)) p.quartos.push(e.apartamento);
      if (ehCadeirao(e)) p.cadeiroes += e.quantidade;
      else p.cadeiras += e.quantidade;
      daReserva.set(e.mesaId, p);
    }
    if (anotado.cadeira || anotado.cadeirao) {
      const unica = r.mesaIds.length === 1 ? r.mesaIds[0]! : null;
      const existente = unica ? daReserva.get(unica) : undefined;
      if (existente) existente.anotado = anotado;
      else daReserva.set("anotado", { ...novo(r.mesaIds, [...r.apartamentos]), anotado });
    }
    pedidos.push(...daReserva.values());
  }
  return pedidos;
}

export interface FiltroPedidos {
  busca: string;
  tipo: "todos" | "cadeira" | "cadeirao" | "conferir";
  local: "todos" | Local;
  ordem: OrdemPedidos;
}

const temNota = (p: PedidoMesa) => p.anotado.cadeira || p.anotado.cadeirao;

export function filtrarPedidos(pedidos: PedidoMesa[], f: FiltroPedidos) {
  const termo = normalizar(f.busca);
  const numero = /^\d+$/.test(termo);
  const mesa = (p: PedidoMesa) => p.mesas[0] ?? Infinity;
  return pedidos
    .filter((p) => {
      if (f.tipo === "cadeira" && !p.cadeiras && !p.anotado.cadeira) return false;
      if (f.tipo === "cadeirao" && !p.cadeiroes && !p.anotado.cadeirao) return false;
      if (f.tipo === "conferir" && !temNota(p)) return false;
      if (f.local !== "todos" && p.local !== f.local && p.local !== "ambos") return false;
      if (!termo) return true;
      // Número procura a mesa ou o quarto exatos: "15" não deve trazer a mesa 158.
      if (numero) return p.mesas.includes(Number(termo)) || p.quartos.includes(termo);
      return normalizar(
        [p.reserva.responsavel, p.reserva.codigo, p.reserva.observacao ?? ""].join(" "),
      ).includes(termo);
    })
    .sort((a, b) => {
      if (f.ordem === "quarto") {
        const q = (a.quartos[0] ?? "").localeCompare(b.quartos[0] ?? "", "pt-BR", {
          numeric: true,
        });
        if (q) return q;
      }
      if (f.ordem === "quantidade") {
        const q = b.cadeiras + b.cadeiroes - a.cadeiras - a.cadeiroes;
        if (q) return q;
      }
      return mesa(a) - mesa(b);
    });
}

export function somarPedidos(pedidos: PedidoMesa[]) {
  return {
    // "101 ou 116" é um pedido para uma mesa só, ainda sem definir qual.
    mesas: new Set(pedidos.map((p) => p.mesas[0])).size,
    cadeiras: pedidos.reduce((s, p) => s + p.cadeiras, 0),
    cadeiroes: pedidos.reduce((s, p) => s + p.cadeiroes, 0),
    conferir: pedidos.filter(temNota).length,
  };
}
