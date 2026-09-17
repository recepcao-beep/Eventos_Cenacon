import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Layout } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { selecionarEvento, useEstado, useEventoAtivo } from "@/lib/store";

export const Route = createFileRoute("/consulta")({ component: Consulta });
const normalizar = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
function Consulta() {
  const estado = useEstado(),
    dados = useEventoAtivo(),
    [busca, setBusca] = useState("");
  const termo = normalizar(busca);
  const encontrados =
    dados?.reservas.filter((r) => {
      const nomes = dados.apartamentos
        .filter((a) => r.apartamentos.includes(a.numero))
        .flatMap((a) => a.hospedes.map((h) => h.nome));
      const mesas = r.mesaIds.map((id) =>
        String(dados.mesas.find((m) => m.id === id)?.numero ?? ""),
      );
      return (
        termo &&
        normalizar(
          [r.codigo, r.responsavel, ...r.apartamentos, ...nomes, ...mesas].join(" "),
        ).includes(termo)
      );
    }) ?? [];
  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Consultar reserva</h1>
          <p className="text-sm text-muted-foreground">
            Encontre a mesa do hóspede e abra o caminho desde a entrada.
          </p>
        </div>
        <label className="block space-y-1 text-sm">
          Evento
          <select
            className="block w-full rounded-md border bg-background p-3"
            value={estado.eventoAtivoId ?? ""}
            onChange={(e) => selecionarEvento(e.target.value)}
          >
            <option value="" disabled>
              Selecione o evento
            </option>
            {estado.eventos.map((d) => (
              <option key={d.evento.id} value={d.evento.id}>
                {d.evento.nome} · {d.evento.data}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          Nome, quarto, mesa ou código do ticket
          <Input
            placeholder="Ex.: Maria, 204 ou CV-003"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </label>
        {!dados ? (
          <p>Nenhum evento disponível. Aguarde o cadastro pela recepção.</p>
        ) : !termo ? (
          <p className="text-muted-foreground">Digite os dados do hóspede para consultar.</p>
        ) : !encontrados.length ? (
          <p role="status">Nenhuma reserva encontrada neste evento.</p>
        ) : (
          <>
            <p role="status" className="text-sm text-muted-foreground">
              {encontrados.length} reserva(s) encontrada(s)
            </p>
            {encontrados.map((r) => (
              <article key={r.id} className="space-y-3 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h2 className="text-lg font-semibold">{r.responsavel || "Reserva"}</h2>
                  <span className="text-sm text-muted-foreground">{r.codigo}</span>
                </div>
                <p>
                  Quarto(s): <strong>{r.apartamentos.join(", ")}</strong> · {r.pessoas} pessoa(s)
                </p>
                <p className="text-sm text-muted-foreground">
                  {dados.apartamentos
                    .filter((a) => r.apartamentos.includes(a.numero))
                    .flatMap((a) => a.hospedes.map((h) => h.nome))
                    .join(" · ")}
                </p>
                {r.observacao ? (
                  <p className="rounded-md bg-muted p-3 text-sm">
                    <strong>Observação:</strong> {r.observacao}
                  </p>
                ) : null}
                {(r.cadeirasExtras ?? []).map((e, i) => (
                  <p key={i} className="text-sm">
                    Quarto {e.apartamento}: {e.quantidade} cadeira(s) extra(s) na mesa{" "}
                    {dados.mesas.find((m) => m.id === e.mesaId)?.numero ?? "—"}.
                  </p>
                ))}
                <div className="flex flex-wrap gap-2">
                  {r.mesaIds.map((id) => {
                    const mesa = dados.mesas.find((m) => m.id === id);
                    return mesa ? (
                      <Link
                        key={id}
                        to="/rotas"
                        search={{ mesa: mesa.numero }}
                        className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
                      >
                        Mesa {mesa.numero} · Traçar rota
                      </Link>
                    ) : null;
                  })}
                </div>
              </article>
            ))}
          </>
        )}
      </div>
    </Layout>
  );
}
