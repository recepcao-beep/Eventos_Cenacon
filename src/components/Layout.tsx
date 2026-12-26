import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { hidratar, salvarAgora, selecionarEvento, useEstado, useEventoAtivo } from "@/lib/store";
import { AvisoConexao, SituacaoNuvem } from "./AcessoNuvem";
import { aguardarSincronizacao, useNuvem } from "@/lib/nuvem";
import { LayoutDashboard, Users, Map, Route as RouteIcon, Settings, Monitor } from "lucide-react";
import { toast } from "sonner";

const grupos = [
  { to: "/painel", label: "Início", icon: LayoutDashboard, paths: ["/painel"] },
  {
    to: "/hospedes",
    label: "Hóspedes",
    icon: Users,
    paths: ["/hospedes", "/importar", "/relatorio", "/cadeiras"],
  },
  { to: "/mapa", label: "Mapa", icon: Map, paths: ["/mapa", "/eventos"] },
  { to: "/consulta", label: "Consultas", icon: RouteIcon, paths: ["/consulta", "/rotas"] },
] as const;
const secoes = {
  "/painel": [],
  "/hospedes": [
    { to: "/hospedes", label: "Lista de hóspedes" },
    { to: "/importar", label: "Importação" },
    { to: "/relatorio", label: "Relação da equipe" },
    { to: "/cadeiras", label: "Cadeiras e cadeirões" },
  ],
  "/mapa": [
    { to: "/mapa", label: "Mapa e reservas" },
    { to: "/eventos", label: "Eventos e backups" },
  ],
  "/consulta": [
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
  const abas = grupo ? secoes[grupo.to] : [];
  const menu = nuvem.papel === "equipe" ? [] : grupos;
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
    <div className={`min-h-dvh bg-background ${menu.length ? "pb-20 lg:pb-0" : ""}`}>
      <header className="sticky top-0 z-20 border-b bg-card print:hidden">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center gap-2 px-3 sm:px-4 lg:h-16 lg:gap-4">
          <img
            src="/icons/logo.webp"
            alt=""
            width={38}
            height={38}
            className="size-9 shrink-0 rounded-lg"
          />
          <p className="hidden font-titulo text-lg leading-none whitespace-nowrap sm:block">
            Hotel Village Inn
          </p>
          <nav aria-label="Navegação principal" className="ml-2 hidden h-full gap-1 lg:flex">
            {menu.map((g) => (
              <Link
                key={g.to}
                to={g.to}
                aria-current={grupo === g ? "page" : undefined}
                className={`flex items-center gap-2 border-b-2 px-3 pt-0.5 text-sm transition-colors ${grupo === g ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                <g.icon className="size-4" />
                {g.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            {estado.hidratado && estado.eventos.length > 0 ? (
              <select
                aria-label="Evento ativo"
                className="h-10 max-w-40 min-w-0 truncate rounded-lg border bg-background px-2 text-sm font-medium sm:max-w-56"
                value={dados?.evento.id ?? ""}
                onChange={(e) => selecionarEvento(e.target.value)}
              >
                {dados ? null : (
                  <option value="" disabled>
                    Escolha o evento
                  </option>
                )}
                {estado.eventos.map((d) => (
                  <option key={d.evento.id} value={d.evento.id}>
                    {d.evento.nome}
                  </option>
                ))}
              </select>
            ) : null}
            <SituacaoNuvem />
            {nuvem.papel !== "equipe" ? (
              <Link
                to="/configuracoes"
                aria-label="Configurações da etiqueta"
                title="Configurações da etiqueta"
                className={`grid size-10 shrink-0 place-items-center rounded-lg hover:bg-accent ${caminho === "/configuracoes" ? "text-primary" : "text-muted-foreground"}`}
              >
                <Settings className="size-5" />
              </Link>
            ) : null}
          </div>
        </div>
      </header>
      <AvisoConexao />
      <main className="mx-auto max-w-[1680px] px-3 py-3 sm:px-4 lg:py-4">
        {abas.length > 0 ? (
          <div className="mb-3 flex items-center justify-between gap-3 lg:mb-4 print:hidden">
            <nav aria-label="Seções" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1">
              {abas.map((a) => (
                <Link
                  key={a.to}
                  to={a.to}
                  aria-current={caminho === a.to ? "page" : undefined}
                  className={`flex h-10 shrink-0 items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors ${caminho === a.to ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {a.label}
                </Link>
              ))}
            </nav>
            {grupo?.to === "/mapa" ? (
              <button
                type="button"
                disabled={!dados || abrindo}
                onClick={() => void abrirTV()}
                className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm hover:bg-accent disabled:opacity-50"
              >
                <Monitor className="size-4" />
                <span className="max-sm:sr-only">{abrindo ? "Abrindo…" : "Abrir TV"}</span>
              </button>
            ) : null}
          </div>
        ) : null}
        {children}
      </main>
      {menu.length ? (
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
        >
          {menu.map((g) => (
            <Link
              key={g.to}
              to={g.to}
              aria-current={grupo === g ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-xs ${grupo === g ? "font-semibold text-primary" : "text-muted-foreground"}`}
            >
              <g.icon className="size-5" />
              {g.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

export function Carregando() {
  return (
    <Layout>
      <p role="status" className="py-16 text-center text-muted-foreground">
        Carregando o salão…
      </p>
    </Layout>
  );
}

export function SemEvento() {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <p className="titulo-secao">Nenhum evento selecionado</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Crie um evento ou escolha um dos que já existem para montar o salão.
      </p>
      <Link
        to="/eventos"
        className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        Ver eventos
      </Link>
    </div>
  );
}
