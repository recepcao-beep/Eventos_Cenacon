import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { MapaSalao } from "@/components/MapaSalao";
import { COR_EM_RESERVA, useMesasEmReserva } from "@/lib/emReserva";
import { configSalao } from "@/lib/tipos";
import { useNuvem } from "@/lib/nuvem";
import {
  contarMesas,
  hidratar,
  indicadores,
  situacaoDasMesas,
  useEstado,
  useEventoAtivo,
} from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tv")({
  validateSearch: (search: Record<string, unknown>): { evento?: string } =>
    typeof search["evento"] === "string" ? { evento: search["evento"] } : {},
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
  const dados = evento ? (estado.eventos.find((d) => d.evento.id === evento) ?? null) : ativo;
  const semInternet = useNuvem().status === "reconectando";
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
      <div className="flex h-screen items-center justify-center bg-background p-8 text-center text-3xl text-muted-foreground">
        {estado.hidratado && evento
          ? "Este evento não está disponível. Abra a TV novamente pelo mapa do salão."
          : "Aguardando o início do atendimento…"}
      </div>
    );
  }

  const total = contarMesas(situacaoDasMesas(dados));
  return (
    <div
      className="flex h-dvh flex-col gap-[1.6vh] p-[2vh]"
      style={
        classico
          ? { backgroundColor: "#fbf7ec", color: "#25402f" }
          : { backgroundColor: "#0b1814", color: "#f5f0e3" }
      }
    >
      <header className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="font-titulo text-[clamp(1.4rem,5.4vmin,4.5rem)] leading-none">
            {dados.evento.nome}
          </h1>
          <p className="mt-[0.8vh] text-[clamp(0.85rem,2.5vmin,2rem)] opacity-75">
            Hotel Village Inn, {dados.evento.salao}
          </p>
        </div>
        <p className="flex shrink-0 items-end gap-[1.2vmin] leading-none">
          <span
            className="text-[clamp(2.4rem,9.5vmin,8rem)] leading-[0.8] font-bold tabular-nums"
            style={{ color: cores.disponivel }}
          >
            {i.mesasDisponiveis}
          </span>
          <span className="text-[clamp(0.85rem,2.5vmin,2rem)] leading-tight">
            mesas
            <br />
            livres
          </span>
        </p>
      </header>

      <MapaSalao
        selecionadas={emReserva}
        dados={dados}
        modo="tv"
        className={cn("min-h-0 flex-1", classico ? "border-[#b08d4f]" : "border-transparent")}
      />

      <footer className="flex flex-wrap items-center justify-center gap-x-[4vmin] gap-y-1 text-[clamp(0.85rem,2.5vmin,2rem)]">
        {[
          { cor: cores.disponivel, texto: "Livre" },
          { cor: COR_EM_RESERVA, texto: "Sendo reservada agora" },
          { cor: cores.reservada, texto: "Reservada" },
          { cor: cores.indisponivel, texto: "Indisponível", n: total.indisponivel },
        ]
          .filter((l) => l.n !== 0)
          .map((l) => (
            <span key={l.texto} className="flex items-center gap-[0.5em]">
              <span className="size-[0.8em] rounded-full" style={{ backgroundColor: l.cor }} />
              {l.texto}
            </span>
          ))}
      </footer>
      {semInternet ? (
        <p
          role="status"
          className="fixed right-3 bottom-3 rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-medium text-amber-950"
        >
          Reconectando…
        </p>
      ) : null}
    </div>
  );
}
