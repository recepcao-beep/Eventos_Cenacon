import { createFileRoute } from "@tanstack/react-router";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useEstado, useEventoAtivo } from "@/lib/store";

import { baixarCsv } from "@/lib/csv";
import { descreverExtra, ehCadeirao } from "@/lib/pedidos";
import { quando } from "@/lib/tipos";

export const Route = createFileRoute("/relatorio")({ component: Relatorio });

function Relatorio() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  if (!estado.hidratado) return <Carregando />;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );
  const linhas = dados.reservas
    .flatMap((r) =>
      r.apartamentos.map((quarto) => {
        const extras = (r.cadeirasExtras ?? []).filter((e) => e.apartamento === quarto);
        return {
          codigo: r.codigo,
          quarto,
          responsavel: r.responsavel,
          mesas: r.mesaIds
            .map((id) => dados.mesas.find((m) => m.id === id)?.numero ?? "—")
            .join(", "),
          quantidade: extras.reduce((s, e) => s + (ehCadeirao(e) ? 0 : e.quantidade), 0),
          cadeiroes: extras.reduce((s, e) => s + (ehCadeirao(e) ? e.quantidade : 0), 0),
          destino: extras
            .map(
              (e) =>
                `${descreverExtra(e)} na mesa ${dados.mesas.find((m) => m.id === e.mesaId)?.numero ?? "—"}`,
            )
            .join("; "),
          observacao: r.observacao ?? "",
        };
      }),
    )
    .sort((a, b) => a.quarto.localeCompare(b.quarto, "pt-BR", { numeric: true }));
  const total = linhas.reduce((s, l) => s + l.quantidade, 0);
  const totalCadeiroes = linhas.reduce((s, l) => s + l.cadeiroes, 0);
  function exportar() {
    const tabela = [
      [
        "Quarto",
        "Reserva",
        "Responsável",
        "Mesas",
        "Cadeiras extras",
        "Cadeirões",
        "Destino das extras",
        "Observações da reserva",
      ],
      ...linhas.map((l) => [
        l.quarto,
        l.codigo,
        l.responsavel,
        l.mesas,
        l.quantidade,
        l.cadeiroes,
        l.destino,
        l.observacao,
      ]),
    ];
    baixarCsv("relacao-reservas.csv", tabela);
  }
  return (
    <Layout>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="titulo-pagina">Relação da equipe</h1>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!linhas.length} onClick={exportar}>
            Exportar CSV
          </Button>
          <Button disabled={!linhas.length} onClick={() => window.print()}>
            Imprimir relação
          </Button>
        </div>
      </div>
      <section className="relatorio-impressao space-y-4">
        <h2 className="titulo-secao">
          {dados.evento.nome}, {quando(dados.evento)}
        </h2>
        <p>
          {dados.reservas.length} reserva(s) · {linhas.length} quarto(s) ·{" "}
          <strong>
            {total} cadeira(s) extra(s) · {totalCadeiroes} cadeirão(ões)
          </strong>
        </p>
        <p className="text-sm text-muted-foreground">
          Observações são da reserva e aparecem nos quartos vinculados. Cada cadeira extra é contada
          somente no seu quarto.
        </p>
        {linhas.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Quarto / reserva",
                    "Responsável",
                    "Mesas",
                    "Extras / destino",
                    "Observações",
                  ].map((h) => (
                    <th key={h} className="border p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={`${l.codigo}:${l.quarto}`}>
                    <td className="border p-3 align-top">
                      <strong>{l.quarto}</strong>
                      <br />
                      {l.codigo}
                    </td>
                    <td className="border p-3 align-top">{l.responsavel}</td>
                    <td className="border p-3 align-top">{l.mesas}</td>
                    <td className="border p-3 align-top">{l.destino || "—"}</td>
                    <td className="max-w-md whitespace-pre-wrap break-words border p-3 align-top">
                      {l.observacao || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Nenhuma reserva confirmada neste evento.</p>
        )}
      </section>
    </Layout>
  );
}
