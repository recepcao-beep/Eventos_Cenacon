import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { MapaSalao } from "@/components/MapaSalao";
import { COR_EM_RESERVA, useMesasEmReserva } from "@/lib/emReserva";
import { configSalao } from "@/lib/tipos";
import { hidratar, indicadores, useEstado, useEventoAtivo } from "@/lib/store";

export const Route = createFileRoute("/tv")({
  validateSearch: (search: Record<string, unknown>): { evento?: string } => typeof search['evento'] === 'string' ? {evento: search['evento']} : {},
  head: () => ({
    meta: [
      { title: "Mapa das mesas — Ceia Village Inn" },
      {
        name: "description",
        content: "Exibição em tela cheia do mapa do salão com as mesas disponíveis da ceia.",
      },
      { property: "og:title", content: "Mapa das mesas — Ceia Village Inn" },
      { property: "og:description", content: "Escolha sua mesa acompanhando o mapa ao vivo." },
    ],
  }),
  component: Tv,
});

function Tv() {
  const estado = useEstado();
  const ativo = useEventoAtivo();
  const { evento } = Route.useSearch();
  const dados = evento ? estado.eventos.find(d=>d.evento.id===evento) ?? null : ativo;
  const emReserva = useMesasEmReserva(dados?.evento.id);
  const i = indicadores(dados);
  const cfg = configSalao(dados?.config);
  const cores = cfg.cores;
  const classico = cfg.tema === "classico";

  useEffect(() => {
    hidratar();
  }, []);

  if (!estado.hidratado || !dados) {
    return (
      <div className="flex h-screen items-center justify-center bg-black text-3xl text-white">
        {estado.hidratado && evento ? 'Este evento não está disponível. Abra a TV novamente pelo mapa do salão.' : 'Aguardando o início do atendimento…'}
      </div>
    );
  }

  return (
    <div
      className="flex h-screen flex-col p-6"
      style={
        classico
          ? { backgroundColor: "#fbf7ec", color: "#25402f", fontFamily: "Georgia, 'Times New Roman', serif" }
          : { backgroundColor: "#000", color: "#fff" }
      }
    >
      <header className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">HOTEL VILLAGE INN</h1>
          <p className={classico ? "text-2xl opacity-70" : "text-2xl text-neutral-400"}>
            {dados.evento.nome} · {dados.evento.salao}
          </p>
        </div>
        <div className="text-right">
          <p className="text-6xl font-extrabold" style={{ color: cores.disponivel }}>
            {i.mesasDisponiveis}
          </p>
          <p className={classico ? "text-2xl opacity-70" : "text-2xl text-neutral-400"}>mesas disponíveis</p>
        </div>
      </header>

      <MapaSalao selecionadas={emReserva} dados={dados} modo="tv" className={classico ? "min-h-0 flex-1 border-[#b08d4f]" : "min-h-0 flex-1 border-neutral-800"} />

      <footer className="mt-4 flex items-center justify-center gap-10 text-2xl">
        {[
          { cor: cores.disponivel, texto: "Disponível" },
          { cor: cores.reservada, texto: "Reservada" },
          { cor: COR_EM_RESERVA, texto: "Em reserva" },
          { cor: cores.indisponivel, texto: "Indisponível" },
        ].map((l) => (
          <span key={l.texto} className="flex items-center gap-3">
            <span className="h-6 w-6 rounded-full" style={{ backgroundColor: l.cor }} />
            {l.texto}
          </span>
        ))}
      </footer>
    </div>
  );
}
