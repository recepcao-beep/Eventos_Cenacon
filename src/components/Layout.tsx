import { Link } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { hidratar, useEstado, useEventoAtivo } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { BarraNuvem } from './AcessoNuvem';
import { useNuvem } from '@/lib/nuvem';
import {
  CalendarDays,
  LayoutDashboard,
  Upload,
  Users,
  Map,
  Monitor,
  Settings,
} from "lucide-react";

const NAV = [
  { to: "/", label: "Início", icon: CalendarDays },
  { to: "/painel", label: "Painel", icon: LayoutDashboard },
  { to: "/importar", label: "Importação", icon: Upload },
  { to: "/hospedes", label: "Hóspedes", icon: Users },
  { to: "/mapa", label: "Mapa do salão", icon: Map },
  { to: "/relatorio", label: "Relação da equipe", icon: Users },
  { to: "/rotas", label: "Rotas das mesas", icon: Map },
  { to: "/consulta", label: "Consultar reserva", icon: Users },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

export function Layout({ children }: { children: ReactNode }) {
  const nuvem = useNuvem();
  const estado = useEstado();
  const dados = useEventoAtivo();

  useEffect(() => {
    hidratar();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <BarraNuvem />
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-3">
          <div className="mr-4 flex items-center gap-3">
            <img src="/icons/icon-192.png" alt="Eventos Cenacon" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl" />
            <div>
            <p className="text-sm font-semibold tracking-wide text-foreground">HOTEL VILLAGE INN</p>
            <p className="text-xs text-muted-foreground">Reservas de mesas da Ceia</p>
            </div>
          </div>
          <nav className="flex flex-wrap gap-1">
            {NAV.filter(item=>nuvem.papel !== 'equipe' || ['/consulta','/rotas'].includes(item.to)).map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                activeOptions={{ exact: item.to === "/" }}
                activeProps={{ className: "bg-accent text-foreground font-medium" }}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
            <a
              href="/tv"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Monitor className="h-4 w-4" />
              Abrir TV
            </a>
          </nav>
          <div className="ml-auto">
            {estado.hidratado && dados ? (
              <Badge variant="secondary" className="text-sm">
                {dados.evento.nome} · {dados.evento.data}
              </Badge>
            ) : estado.hidratado ? (
              <Badge variant="outline">Nenhum evento selecionado</Badge>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 py-6">{children}</main>
    </div>
  );
}

export function SemEvento() {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <p className="text-lg font-medium">Nenhuma ceia selecionada</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Vá para o Início e crie ou selecione um evento para começar.
      </p>
      <Link
        to="/"
        className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        Ir para o Início
      </Link>
    </div>
  );
}
