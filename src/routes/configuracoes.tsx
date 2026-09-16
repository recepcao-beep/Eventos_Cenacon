import { createFileRoute } from "@tanstack/react-router";
import { Layout } from "@/components/Layout";
import { TicketTermico } from "@/components/Ticket";
import { EditorTicket } from "@/components/EditorTicket";
import { useEstado, useEventoAtivo, definirConfigTicket } from "@/lib/store";
import { configTicket, TICKET_PADRAO } from "@/lib/tipos";
import type { ConfigTicket, Reserva } from "@/lib/tipos";

export const Route = createFileRoute("/configuracoes")({
  component: Pagina,
  head: () => ({
    meta: [
      { title: "Configurações da etiqueta · Ceia Village Inn" },
      {
        name: "description",
        content:
          "Ajuste fonte, tamanhos, negrito, alinhamentos e QR Code da etiqueta térmica da Ceia do Hotel Village Inn.",
      },
      { property: "og:title", content: "Configurações da etiqueta · Ceia Village Inn" },
      {
        property: "og:description",
        content: "Personalize a etiqueta térmica impressa para as mesas da Ceia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Pagina() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const eventoId = estado.eventoAtivoId;
  if (!dados || !eventoId) return <Layout>{null}</Layout>;

  const exemploReal = dados.reservas[0];
  const exemplo: Reserva = exemploReal ?? {
    id: "exemplo",
    codigo: "CV-000",
    mesaIds: dados.mesas[0] ? [dados.mesas[0].id] : [],
    apartamentos: ["101"],
    responsavel: "Nome do hóspede",
    pessoas: 4,
    criadoEm: new Date().toISOString(),
    impressoes: 0,
  };

  return (
    <Layout>
      <h1 className="mb-1 text-2xl font-semibold">Configurações</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Ajuste a aparência da etiqueta térmica. O modelo abaixo é apenas uma prévia
        {exemploReal ? " da primeira reserva" : " com dados de exemplo"}; as mudanças valem para
        todas as impressões deste evento.
      </p>
      <div className="grid gap-6 xl:grid-cols-[auto_minmax(0,1fr)]">
        <div className="w-fit rounded-xl bg-white p-4 text-black shadow">
          <TicketTermico dados={dados} reserva={exemplo} />
        </div>
        <div className="rounded-xl border bg-card p-4">
          <EditorTicket
            cfg={configTicket(dados.ticket)}
            aoMudar={(parcial: Partial<ConfigTicket>) => definirConfigTicket(eventoId, parcial)}
            aoRestaurar={() => definirConfigTicket(eventoId, { ...TICKET_PADRAO })}
          />
        </div>
      </div>
    </Layout>
  );
}
