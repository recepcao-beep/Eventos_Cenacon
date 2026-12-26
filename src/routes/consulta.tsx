import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Layout } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { descreverExtra } from "@/lib/pedidos";
import { quando } from "@/lib/tipos";
import { normalizar } from "@/lib/utils";
import { selecionarEvento, useEstado, useEventoAtivo } from "@/lib/store";

export const Route = createFileRoute("/consulta")({ component: Consulta });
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
          <h1 className="titulo-pagina">Consultar reserva</h1>
          <p className="text-sm text-muted-foreground">
            Encontre a mesa do hóspede e abra o caminho desde a entrada.
          </p>
        </div>
        <label className="block space-y-1 text-sm">
          Evento
          <select
            className="block h-12 w-full rounded-lg border bg-card px-3 text-base"
            value={estado.eventoAtivoId ?? ""}
            onChange={(e) => selecionarEvento(e.target.value)}
          >
            <option value="" disabled>
              Selecione o evento
            </option>
            {estado.eventos.map((d) => (
              <option key={d.evento.id} value={d.evento.id}>
                {d.evento.nome}, {quando(d.evento)}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          Nome, quarto, mesa ou código do ticket
          <Input
            className="h-12 bg-card text-base md:text-base"
            type="search"
            enterKeyHint="search"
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
              {encontrados.length === 1
                ? "1 reserva encontrada"
                : `${encontrados.length} reservas encontradas`}
            </p>
            {encontrados.map((r) => (
              <article key={r.id} className="painel space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <h2 className="titulo-secao">{r.responsavel || "Reserva"}</h2>
                  <span className="text-sm text-muted-foreground">{r.codigo}</span>
                </div>
                <p>
                  {r.apartamentos.length > 1 ? "Quartos" : "Quarto"}{" "}
                  <strong>{r.apartamentos.join(", ")}</strong>, {r.pessoas}{" "}
                  {r.pessoas === 1 ? "pessoa" : "pessoas"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {dados.apartamentos
                    .filter((a) => r.apartamentos.includes(a.numero))
                    .flatMap((a) => a.hospedes.map((h) => h.nome))
                    .join(", ")}
                </p>
                {r.observacao ? (
                  <p className="rounded-md bg-muted p-3 text-sm">
                    <strong>Observação:</strong> {r.observacao}
                  </p>
                ) : null}
                {(r.cadeirasExtras ?? []).map((e, i) => (
                  <p key={i} className="text-sm">
                    Quarto {e.apartamento}: {descreverExtra(e)} na mesa{" "}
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
                        Levar até a mesa {mesa.numero}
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
