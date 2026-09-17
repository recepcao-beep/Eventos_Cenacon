import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { hidratar, salvarAgora, selecionarEvento, useEstado, useEventoAtivo } from "@/lib/store";
import { BarraNuvem } from "./AcessoNuvem";
import { aguardarSincronizacao, useNuvem } from "@/lib/nuvem";
import { LayoutDashboard, Users, Map, Route as RouteIcon, Settings, Monitor } from "lucide-react";
import { toast } from "sonner";

const grupos = [
  { to: "/painel", label: "Dashboard", icon: LayoutDashboard, paths: ["/painel"] },
  {
    to: "/hospedes",
    label: "Hóspedes",
    icon: Users,
    paths: ["/hospedes", "/importar", "/relatorio"],
  },
  { to: "/mapa", label: "Mapa do salão", icon: Map, paths: ["/mapa", "/eventos"] },
  { to: "/consulta", label: "Consultas e rotas", icon: RouteIcon, paths: ["/consulta", "/rotas"] },
] as const;
const secoes = {
  hospedes: [
    { to: "/hospedes", label: "Lista de hóspedes" },
    { to: "/importar", label: "Importação" },
    { to: "/relatorio", label: "Relação da equipe" },
  ],
  mapa: [
    { to: "/mapa", label: "Mapa e reservas" },
    { to: "/eventos", label: "Eventos e backups" },
  ],
  consulta: [
    { to: "/consulta", label: "Consultar hóspedes" },
    { to: "/rotas", label: "Rotas das mesas" },
  ],
} as const;
export function Layout({ children }: { children: ReactNode }) {
  const nuvem = useNuvem(),
    estado = useEstado(),
    dados = useEventoAtivo();
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const [abrindo, setAbrindo] = useState(false);
  const grupo = grupos.find((g) => (g.paths as readonly string[]).includes(caminho));
  const abas =
    grupo?.to === "/hospedes"
      ? secoes.hospedes
      : grupo?.to === "/mapa"
        ? secoes.mapa
        : grupo?.to === "/consulta"
          ? secoes.consulta
          : [];
  useEffect(() => {
    hidratar();
  }, []);
  async function abrirTV() {
    if (!dados || abrindo) return;
    const janela = window.open("about:blank", "_blank");
    if (!janela) {
      toast.error("Permita abrir uma nova aba para exibir a TV.");
      return;
    }
    janela.opener = null;
    setAbrindo(true);
    try {
      salvarAgora();
      await aguardarSincronizacao();
      janela.location.href = `/tv?evento=${encodeURIComponent(dados.evento.id)}`;
    } catch {
      janela.close();
      toast.error("O mapa ainda não foi salvo. Verifique a conexão antes de abrir a TV.");
    } finally {
      setAbrindo(false);
    }
  }
  return (
    <div className="min-h-screen bg-background">
      <BarraNuvem />
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-3 flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="Eventos Cenacon"
              width={40}
              height={40}
              className="rounded-xl"
            />
            <div>
              <p className="text-sm font-semibold">HOTEL VILLAGE INN</p>
              <p className="text-xs text-muted-foreground">Reservas de mesas da Ceia</p>
            </div>
          </div>
          <nav
            aria-label="Navegação principal"
            className="order-3 flex w-full flex-wrap gap-1 lg:order-none lg:w-auto"
          >
            {grupos
              .filter((g) => nuvem.papel !== "equipe" || g.to === "/consulta")
              .map((g) => (
                <Link
                  key={g.to}
                  to={g.to}
                  aria-current={grupo === g ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${grupo === g ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:bg-accent"}`}
                >
                  <g.icon className="h-4 w-4" />
                  {g.label}
                </Link>
              ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {estado.hidratado && estado.eventos.length > 0 ? (
              <select
                aria-label="Evento ativo"
                className="max-w-44 rounded-md border bg-background px-2 py-2 text-xs"
                value={dados?.evento.id ?? ""}
                onChange={(e) => selecionarEvento(e.target.value)}
              >
                {estado.eventos.map((d) => (
                  <option key={d.evento.id} value={d.evento.id}>
                    {d.evento.nome}
                  </option>
                ))}
              </select>
            ) : null}
            {nuvem.papel !== "equipe" ? (
              <Link
                to="/configuracoes"
                aria-label="Configurações"
                title="Configurações"
                className="rounded-md p-2 text-muted-foreground hover:bg-accent"
              >
                <Settings className="h-5 w-5" />
              </Link>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 py-6">
        {abas.length > 0 ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
            <nav aria-label="Seções" className="flex flex-wrap gap-2">
              {abas.map((a) => (
                <Link
                  key={a.to}
                  to={a.to}
                  className={`rounded-md px-3 py-2 text-sm ${caminho === a.to ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                >
                  {a.label}
                </Link>
              ))}
            </nav>
            {grupo?.to === "/mapa" ? (
              <button
                disabled={!dados || abrindo}
                onClick={() => void abrirTV()}
                className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm disabled:opacity-50"
              >
                <Monitor className="h-4 w-4" />
                {abrindo ? "Salvando e abrindo…" : "Abrir TV"}
              </button>
            ) : null}
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
export function SemEvento() {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <p className="text-lg font-medium">Nenhuma ceia selecionada</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Crie ou selecione um evento em Mapa do salão.
      </p>
      <Link
        to="/eventos"
        className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
      >
        Gerenciar eventos
      </Link>
    </div>
  );
}
