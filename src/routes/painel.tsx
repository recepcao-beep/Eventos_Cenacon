import { createFileRoute, Link } from "@tanstack/react-router";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { Legenda } from "@/components/MapaSalao";
import { MiniSalao } from "@/components/MiniSalao";
import { Button } from "@/components/ui/button";
import { contarMesas, indicadores, situacaoDasMesas, useEstado, useEventoAtivo } from "@/lib/store";
import { configSalao, quando } from "@/lib/tipos";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel da Ceia — Village Inn" },
      {
        name: "description",
        content:
          "Indicadores em tempo real de apartamentos, hóspedes, mesas disponíveis, reservadas e lugares ociosos.",
      },
      { property: "og:title", content: "Painel da Ceia — Village Inn" },
      {
        property: "og:description",
        content: "Acompanhe apartamentos pendentes, mesas livres e lugares ociosos da ceia.",
      },
    ],
  }),
  component: Painel,
});

function Numero({
  valor,
  titulo,
  detalhe,
}: {
  valor: number;
  titulo: string;
  detalhe?: string | undefined;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt>
        {titulo}
        {detalhe ? <span className="block text-sm text-muted-foreground">{detalhe}</span> : null}
      </dt>
      <dd className="text-2xl leading-none font-semibold tabular-nums">{valor}</dd>
    </div>
  );
}

function Painel() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const i = indicadores(dados);

  if (!estado.hidratado) return <Carregando />;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  const participantes = i.hospedesAlocados + i.hospedesPendentes;
  const feito = participantes ? Math.round((i.hospedesAlocados / participantes) * 100) : 0;
  const cores = configSalao(dados.config).cores;

  return (
    <Layout>
      <div className="mb-5">
        <h1 className="titulo-pagina">{dados.evento.nome}</h1>
        <p className="text-muted-foreground">
          {quando(dados.evento)}, {dados.evento.salao}
        </p>
      </div>

      {i.capacidadeTotal < i.hospedes ? (
        <p className="mb-4 rounded-xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm">
          O salão tem {i.capacidadeTotal} lugares para {i.hospedes} hóspedes na casa. Faltam{" "}
          {i.hospedes - i.capacidadeTotal}.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="painel flex flex-col gap-4 sm:p-6">
          <div>
            <p className="font-titulo text-3xl leading-tight sm:text-4xl">
              {participantes === 0
                ? "Importe os hóspedes para começar"
                : i.hospedesPendentes === 0
                  ? "Todos os hóspedes já têm mesa"
                  : `${i.hospedesPendentes} hóspedes ainda sem mesa`}
            </p>
            {participantes > 0 ? (
              <>
                <div
                  role="progressbar"
                  aria-label="Hóspedes com mesa"
                  aria-valuenow={feito}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-4 h-3 overflow-hidden rounded-full bg-background"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${feito}%` }} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {i.hospedesAlocados} de {participantes} hóspedes acomodados ({feito}%)
                </p>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {participantes === 0 ? (
              <Button asChild>
                <Link to="/importar">Importar hóspedes do HITS</Link>
              </Button>
            ) : (
              <>
                <Button asChild>
                  <Link to="/mapa">Reservar mesas</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/hospedes">Ver hóspedes</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/importar">Atualizar pelo HITS</Link>
                </Button>
              </>
            )}
          </div>
          <Link
            to="/mapa"
            aria-label="Abrir o mapa do salão"
            className="block rounded-xl bg-background p-2 sm:p-4"
          >
            <MiniSalao dados={dados} className="h-auto w-full" />
          </Link>
          <Legenda cores={cores} contagem={contarMesas(situacaoDasMesas(dados))} />
        </section>

        <div className="space-y-4">
          <section className="painel sm:px-6">
            <h2 className="titulo-secao">Mesas e lugares</h2>
            <dl className="mt-1 divide-y">
              <Numero titulo="Mesas livres" valor={i.mesasDisponiveis} />
              <Numero titulo="Mesas reservadas" valor={i.mesasReservadas} />
              <Numero titulo="Mesas indisponíveis" valor={i.mesasBloqueadas} />
              <Numero
                titulo="Lugares no salão"
                valor={i.capacidadeTotal}
                detalhe={`${i.mesasTotal} mesas montadas`}
              />
              <Numero
                titulo="Lugares sobrando"
                valor={i.lugaresOciosos}
                detalhe="Cadeiras vazias em mesas reservadas"
              />
            </dl>
          </section>
          <section className="painel sm:px-6">
            <h2 className="titulo-secao">Apartamentos</h2>
            <dl className="mt-1 divide-y">
              <Numero titulo="Com mesa" valor={i.aptosAlocados} />
              <Numero titulo="Sem mesa" valor={i.aptosPendentes} />
              <Numero titulo="Na casa" valor={i.apartamentos} detalhe={`${i.hospedes} hóspedes`} />
            </dl>
          </section>
        </div>
      </div>
    </Layout>
  );
}
