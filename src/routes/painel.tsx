import { createFileRoute, Link } from "@tanstack/react-router";
import { Layout, SemEvento } from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Legenda } from "@/components/MapaSalao";
import { indicadores, useEstado, useEventoAtivo } from "@/lib/store";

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

function Indicador({
  titulo,
  valor,
  detalhe,
  cor,
}: {
  titulo: string;
  valor: number | string;
  detalhe?: string;
  cor?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{titulo}</p>
        <p className="mt-1 text-4xl font-bold" style={cor ? { color: cor } : undefined}>
          {valor}
        </p>
        {detalhe ? <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p> : null}
      </CardContent>
    </Card>
  );
}

function Painel() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const i = indicadores(dados);

  if (!estado.hidratado) return <Layout>Carregando…</Layout>;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  return (
    <Layout>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {dados.evento.nome} · {dados.evento.salao} · {dados.evento.data} às {dados.evento.hora}
          </p>
        </div>
        <Legenda />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="Apartamentos" valor={i.apartamentos} detalhe={`${i.hospedes} hóspedes na casa`} />
        <Indicador
          titulo="Apartamentos com reserva"
          valor={i.aptosAlocados}
          detalhe={`${i.hospedesAlocados} hóspedes com mesa`}
          cor="#2563eb"
        />
        <Indicador
          titulo="Apartamentos pendentes"
          valor={i.aptosPendentes}
          detalhe={`${i.hospedesPendentes} hóspedes sem mesa`}
          cor="#dc2626"
        />
        <Indicador titulo="Lugares não utilizados" valor={i.lugaresOciosos} detalhe="Cadeiras reservadas e vazias" />
        <Indicador titulo="Mesas disponíveis" valor={i.mesasDisponiveis} cor="#16a34a" />
        <Indicador titulo="Mesas reservadas" valor={i.mesasReservadas} cor="#dc2626" />
        <Indicador titulo="Mesas indisponíveis" valor={i.mesasBloqueadas} cor="#6b7280" />
        <Indicador
          titulo="Capacidade do salão"
          valor={i.capacidadeTotal}
          detalhe={`${i.mesasTotal} mesas montadas`}
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          to="/hospedes"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Ver {i.aptosPendentes} pendências
        </Link>
        <Link to="/mapa" className="rounded-md border px-4 py-2 text-sm hover:bg-accent">
          Abrir mapa do salão
        </Link>
        <Link to="/importar" className="rounded-md border px-4 py-2 text-sm hover:bg-accent">
          Importar hóspedes do HITS
        </Link>
      </div>

      {i.capacidadeTotal < i.hospedes ? (
        <p className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          Atenção: a capacidade montada ({i.capacidadeTotal} lugares) é menor que o número de
          hóspedes na casa ({i.hospedes}).
        </p>
      ) : null}
    </Layout>
  );
}
