import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Filter, Pencil, Printer } from "lucide-react";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { EditarReserva } from "@/components/EditarReserva";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { baixarCsv } from "@/lib/csv";
import {
  filtrarPedidos,
  pedidosPorMesa,
  somarPedidos,
  type FiltroPedidos,
  type PedidoMesa,
} from "@/lib/pedidos";
import { useEstado, useEventoAtivo } from "@/lib/store";
import { quando } from "@/lib/tipos";

export const Route = createFileRoute("/cadeiras")({
  head: () => ({ meta: [{ title: "Cadeiras e cadeirões — Village Inn" }] }),
  component: Cadeiras,
});

const SEM_FILTRO: FiltroPedidos = { busca: "", tipo: "todos", local: "todos", ordem: "mesa" };
const LOCAIS = { mezanino: "Mezanino", salao: "Salão", ambos: "Mezanino e salão" } as const;
const TIPOS = {
  todos: "Todos os pedidos",
  cadeira: "Cadeira extra",
  cadeirao: "Cadeirão",
  conferir: "A conferir",
} as const;

const textoMesas = (p: PedidoMesa) => p.mesas.join(" ou ") || "—";
const textoNota = (p: PedidoMesa) =>
  [p.anotado.cadeirao && "cadeirão", p.anotado.cadeira && "cadeira"].filter(Boolean).join(" e ");

function Cadeiras() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const [editando, setEditando] = useState<string | null>(null);
  const pedidos = useMemo(() => (dados ? pedidosPorMesa(dados) : []), [dados]);
  const visiveis = useMemo(() => filtrarPedidos(pedidos, filtro), [pedidos, filtro]);

  if (!estado.hidratado) return <Carregando />;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  const mudar = (parcial: Partial<FiltroPedidos>) => setFiltro((f) => ({ ...f, ...parcial }));
  const geral = somarPedidos(pedidos);
  const total = somarPedidos(visiveis);
  const filtrado =
    filtro.busca.trim() !== "" || filtro.tipo !== "todos" || filtro.local !== "todos";
  const reservaEditada = dados.reservas.find((r) => r.id === editando);
  const campo = "h-10 w-full rounded-lg border bg-background px-2 text-sm";
  const descricaoFiltro = [
    filtro.tipo !== "todos" ? TIPOS[filtro.tipo] : "",
    filtro.local !== "todos" ? LOCAIS[filtro.local] : "",
    filtro.busca.trim() ? `busca “${filtro.busca.trim()}”` : "",
  ]
    .filter(Boolean)
    .join(", ");

  function exportar() {
    baixarCsv("cadeiras-e-cadeiroes.csv", [
      [
        "Mesa",
        "Local",
        "Cadeiras extras",
        "Cadeirões",
        "A conferir",
        "Quarto",
        "Responsável",
        "Reserva",
        "Observação",
      ],
      ...visiveis.map((p) => [
        textoMesas(p),
        LOCAIS[p.local],
        p.cadeiras,
        p.cadeiroes,
        textoNota(p),
        p.quartos.join(", "),
        p.reserva.responsavel,
        p.reserva.codigo,
        p.reserva.observacao ?? "",
      ]),
    ]);
  }

  return (
    <Layout>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="titulo-pagina">Cadeiras e cadeirões</h1>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!visiveis.length} onClick={exportar}>
            Exportar CSV
          </Button>
          <Button disabled={!visiveis.length} onClick={() => window.print()}>
            <Printer />
            Imprimir lista
          </Button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4 print:hidden">
        {(
          [
            ["todos", geral.mesas, "mesas com pedido"],
            ["cadeira", geral.cadeiras, "cadeiras extras"],
            ["cadeirao", geral.cadeiroes, "cadeirões lançados"],
            ["conferir", geral.conferir, "a conferir na observação"],
          ] as const
        ).map(([tipo, n, rotulo]) => (
          <button
            key={tipo}
            type="button"
            aria-pressed={filtro.tipo === tipo}
            onClick={() => mudar({ tipo })}
            className={`painel cursor-pointer text-left transition-colors hover:bg-accent ${filtro.tipo === tipo ? "border-primary!" : ""}`}
          >
            <span
              className={`block text-3xl leading-none font-bold tabular-nums ${tipo === "conferir" && n ? "text-amber-400" : ""}`}
            >
              {n}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">{rotulo}</span>
          </button>
        ))}
      </div>

      <section aria-label="Filtros" className="mb-4 painel print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
          <label className="space-y-1 text-sm">
            <span className="flex items-center gap-1.5">
              <Filter className="size-4" /> Mesa, quarto ou nome
            </span>
            <Input
              type="search"
              className="h-10"
              placeholder="Ex.: 158, 204 ou Maria"
              value={filtro.busca}
              onChange={(e) => mudar({ busca: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            Pedido
            <select
              className={campo}
              value={filtro.tipo}
              onChange={(e) => mudar({ tipo: e.target.value as FiltroPedidos["tipo"] })}
            >
              {Object.entries(TIPOS).map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            Local
            <select
              className={campo}
              value={filtro.local}
              onChange={(e) => mudar({ local: e.target.value as FiltroPedidos["local"] })}
            >
              <option value="todos">Todos</option>
              <option value="mezanino">Mezanino</option>
              <option value="salao">Salão</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            Ordenar por
            <select
              className={campo}
              value={filtro.ordem}
              onChange={(e) => mudar({ ordem: e.target.value as FiltroPedidos["ordem"] })}
            >
              <option value="mesa">Número da mesa</option>
              <option value="quarto">Quarto</option>
              <option value="quantidade">Maior quantidade</option>
            </select>
          </label>
          <Button
            variant="ghost"
            className="h-10"
            disabled={!filtrado}
            onClick={() => setFiltro({ ...SEM_FILTRO, ordem: filtro.ordem })}
          >
            Limpar filtros
          </Button>
        </div>
      </section>

      <section className="relatorio-impressao space-y-3">
        <h2 className="titulo-secao">
          <span className="hidden print:inline">Cadeiras e cadeirões: </span>
          {dados.evento.nome}, {quando(dados.evento)}
        </h2>
        <p role="status" className="text-sm">
          {total.mesas} {total.mesas === 1 ? "mesa" : "mesas"} ·{" "}
          <strong>
            {total.cadeiras} {total.cadeiras === 1 ? "cadeira extra" : "cadeiras extras"}
          </strong>{" "}
          ·{" "}
          <strong>
            {total.cadeiroes} {total.cadeiroes === 1 ? "cadeirão" : "cadeirões"}
          </strong>
          {total.conferir ? ` · ${total.conferir} a conferir` : ""}
          {descricaoFiltro ? ` (filtro: ${descricaoFiltro})` : ""}
        </p>
        {geral.conferir ? (
          <p className="text-sm text-muted-foreground">
            “A conferir” está escrito só na observação e não entra nos totais. Use Editar para
            lançar a quantidade.
          </p>
        ) : null}
        {visiveis.length ? (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="hidden w-[7%] border p-3 print:table-cell">Feito</th>
                  {[
                    "Mesa",
                    "Cadeiras extras",
                    "Cadeirões",
                    "Quarto / responsável",
                    "Observação",
                  ].map((h) => (
                    <th key={h} className="border p-3">
                      {h}
                    </th>
                  ))}
                  <th className="border p-3 print:hidden">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((p) => (
                  <tr key={p.chave}>
                    <td className="hidden border p-3 text-center text-xl print:table-cell">☐</td>
                    <td className="border p-3 align-top">
                      <strong className="text-lg tabular-nums">{textoMesas(p)}</strong>
                      <p className="text-xs text-muted-foreground">{LOCAIS[p.local]}</p>
                    </td>
                    <Quantidade n={p.cadeiras} conferir={p.anotado.cadeira} />
                    <Quantidade n={p.cadeiroes} conferir={p.anotado.cadeirao} />
                    <td className="border p-3 align-top">
                      <strong>{p.quartos.join(", ")}</strong>
                      <p>{p.reserva.responsavel}</p>
                      <p className="text-xs text-muted-foreground">{p.reserva.codigo}</p>
                    </td>
                    <td className="max-w-md border p-3 align-top break-words whitespace-pre-wrap">
                      {p.reserva.observacao || "—"}
                    </td>
                    <td className="border p-3 align-top print:hidden">
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Editar reserva ${p.reserva.codigo}`}
                        onClick={() => setEditando(p.reserva.id)}
                      >
                        <Pencil />
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            {pedidos.length
              ? "Nenhuma mesa com esses filtros."
              : "Nenhum pedido de cadeira extra ou cadeirão neste evento."}
          </p>
        )}
      </section>

      {reservaEditada ? (
        <EditarReserva
          key={reservaEditada.id}
          dados={dados}
          reserva={reservaEditada}
          onFechar={() => setEditando(null)}
        />
      ) : null}
    </Layout>
  );
}

function Quantidade({ n, conferir }: { n: number; conferir: boolean }) {
  return (
    <td className="border p-3 align-top">
      {n || !conferir ? (
        <span className={n ? "text-lg font-bold tabular-nums" : "text-muted-foreground"}>
          {n || "—"}
        </span>
      ) : null}
      {conferir ? <strong className="block text-amber-400">A conferir</strong> : null}
    </td>
  );
}
