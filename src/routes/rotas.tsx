import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { MapaSalao } from "@/components/MapaSalao";
import { CaminhoSalao } from "@/components/CaminhoSalao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { definirRotas, useEstado, useEventoAtivo } from "@/lib/store";
import { calcularRotas } from "@/lib/rotas";
import { configSalao } from "@/lib/tipos";
import { baixarGuia } from "@/lib/guia";
import { montarNavegacao } from "@/lib/navegacao";
import { toast } from "sonner";
import { useNuvem } from "@/lib/nuvem";

export const Route = createFileRoute("/rotas")({
  component: Rotas,
  validateSearch: (search: Record<string, unknown>): { mesa?: number } =>
    Number.isFinite(Number(search["mesa"])) && Number(search["mesa"]) > 0
      ? { mesa: Number(search["mesa"]) }
      : {},
});

function Rotas() {
  const nuvem = useNuvem();
  const consulta = nuvem.papel === "equipe";
  const pesquisa = Route.useSearch();
  const estado = useEstado(),
    dados = useEventoAtivo();
  const [numero, setNumero] = useState(pesquisa.mesa ? String(pesquisa.mesa) : "");
  useEffect(() => {
    if (pesquisa.mesa) setNumero(String(pesquisa.mesa));
  }, [pesquisa.mesa]);
  const [marcando, setMarcando] = useState(false);
  const [ajustes, setAjustes] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [guiando, setGuiando] = useState(false);
  const mapa = useRef<HTMLDivElement>(null);
  const calculo = useMemo(() => (dados ? calcularRotas(dados) : null), [dados]);
  useEffect(() => {
    if (!guiando || !calculo || !dados) return;
    const mesa = dados.mesas.find((m) => m.numero === Number(numero));
    const rota = calculo.rotas.find((r) => r.mesaId === mesa?.id);
    const svg = mapa.current?.querySelector("svg");
    if (!rota?.pontos.length || !svg) {
      setGuiando(false);
      return;
    }
    const host = document.createElement("div");
    document.body.append(host);
    return montarNavegacao(host, svg, rota, () => setGuiando(false));
  }, [guiando, calculo, dados, numero]);
  if (!estado.hidratado) return <Carregando />;
  if (!dados || !calculo)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );
  const cfg = configSalao(dados.config);
  const mesa = dados.mesas.find((m) => String(m.numero) === String(Number(numero)));
  const rota = calculo.rotas.find((r) => r.mesaId === mesa?.id);
  // Enquadra o trajeto inteiro, com folga para os rótulos da entrada e da mesa.
  const foco =
    rota?.pontos.length && mesa
      ? (() => {
          const xs = [...rota.pontos.map((p) => p.x), mesa.x, calculo.config.entrada.x];
          const ys = [...rota.pontos.map((p) => p.y), mesa.y, calculo.config.entrada.y];
          const x = Math.min(...xs) - 220;
          const y = Math.min(...ys) - 220;
          return {
            x,
            y,
            w: Math.max(900, Math.max(...xs) + 220 - x),
            h: Math.max(700, Math.max(...ys) + 220 - y),
          };
        })()
      : null;
  const prontas = calculo.rotas.filter((r) => r.pontos.length > 0).length;
  return (
    <Layout>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="titulo-pagina">Levar hóspedes à mesa</h1>
          <p className="text-sm text-muted-foreground">
            O caminho sai da entrada do térreo, junto à divisória central.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!rota?.pontos.length} onClick={() => setGuiando(true)}>
            Iniciar navegação guiada
          </Button>
          {!consulta ? (
            <Button variant="outline" onClick={() => setAjustes(!ajustes)}>
              Ajustar partida e mezanino
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={baixando || !dados.mesas.length}
            onClick={async () => {
              const svg = mapa.current?.querySelector("svg");
              if (!svg) return;
              setBaixando(true);
              try {
                await baixarGuia(dados, calculo, svg);
                toast.success("Guia baixado. Abra o arquivo no navegador do celular.");
              } catch {
                toast.error("Não foi possível preparar o guia.");
              } finally {
                setBaixando(false);
              }
            }}
          >
            {baixando ? "Preparando…" : "Baixar guia para celular"}
          </Button>
        </div>
      </div>
      <div className="mb-4 grid gap-3 painel sm:grid-cols-[220px_1fr]">
        <label className="space-y-1 text-sm font-medium">
          Número da mesa
          <Input
            aria-label="Número da mesa"
            className="h-12 text-lg md:text-lg"
            inputMode="numeric"
            type="number"
            min={1}
            placeholder="Ex.: 67"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </label>
        <div aria-live="polite">
          {!numero ? (
            <p>Digite o número ou toque na mesa para mostrar o trajeto.</p>
          ) : !mesa ? (
            <p>Mesa não encontrada neste evento.</p>
          ) : rota?.motivo ? (
            <p className="text-amber-500">
              Mesa {mesa.numero}: {rota.motivo}
            </p>
          ) : (
            <>
              <p className="font-semibold">
                Mesa {mesa.numero}, {rota?.andar === 1 ? "no mezanino" : "no térreo"}
              </p>
              <p className="text-sm">
                {rota?.escada
                  ? `Saia da entrada, siga o trecho azul até a ${rota.escada}, suba e siga o trecho laranja até a mesa.`
                  : "Saia da entrada e siga o caminho azul até o marcador da mesa."}
              </p>
            </>
          )}
        </div>
      </div>
      {ajustes && !consulta ? (
        <section className="painel mb-4 space-y-3">
          <p className="text-sm">
            O ponto azul é a partida junto à divisória, no centro indicado. A ala esquerda do
            desenho é o andar superior; as escadas cadastradas no editor fazem a ligação entre os
            pisos.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Button
              variant={marcando ? "default" : "outline"}
              onClick={() => setMarcando(!marcando)}
            >
              {marcando ? "Clique no ponto da entrada…" : "Marcar entrada no mapa"}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                definirRotas(dados.evento.id, {
                  ...calculo.config,
                  entrada: { x: cfg.largura * 0.245, y: cfg.altura * 0.5 },
                })
              }
            >
              Usar ponto da imagem
            </Button>
            <label className="text-sm">
              Limite direito do mezanino (%)
              <Input
                type="number"
                min={0}
                max={90}
                value={Math.round((calculo.config.limiteMezanino / cfg.largura) * 100)}
                onChange={(e) =>
                  definirRotas(dados.evento.id, {
                    ...calculo.config,
                    limiteMezanino:
                      (Math.min(90, Math.max(0, Number(e.target.value))) * cfg.largura) / 100,
                  })
                }
              />
            </label>
            <label className="text-sm">
              Folga dos obstáculos (mapa)
              <Input
                type="number"
                min={0}
                max={100}
                value={calculo.config.folga}
                onChange={(e) =>
                  definirRotas(dados.evento.id, {
                    ...calculo.config,
                    folga: Math.min(100, Math.max(0, Number(e.target.value))),
                  })
                }
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Se uma mesa ficar sem caminho, ajuste sua posição ou os corredores no editor. Imagens
            PNG são decorativas; represente obstáculos físicos com divisórias ou móveis.
          </p>
        </section>
      ) : null}
      <div ref={mapa}>
        <MapaSalao
          dados={dados}
          modo="operacao"
          className="h-[55dvh] min-h-80 lg:h-[62dvh]"
          foco={foco}
          onClickMesa={(m) => setNumero(String(m.numero))}
          onMarcarPonto={
            marcando && !consulta
              ? (p) => {
                  definirRotas(dados.evento.id, {
                    ...calculo.config,
                    entrada: {
                      x: Math.min(cfg.largura - 30, Math.max(30, Math.round(p.x))),
                      y: Math.min(cfg.altura - 30, Math.max(30, Math.round(p.y))),
                    },
                  });
                  setMarcando(false);
                }
              : undefined
          }
          sobreposicao={
            <CaminhoSalao
              entrada={calculo.config.entrada}
              pontos={rota?.pontos ?? []}
              destino={rota?.pontos.length && mesa ? mesa : undefined}
            />
          }
        />
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <p>
          <span className="text-sky-400">● Térreo</span> ·{" "}
          <span className="text-orange-400">● Mezanino</span> · Tracejado branco: escada.
        </p>
        <p>
          {prontas} de {dados.mesas.length} mesas com trajeto.
        </p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Confira o caminho no salão antes do atendimento. O guia mostra uma rota fixa; não rastreia a
        posição do funcionário. Após mudar o layout, baixe novamente o guia dos celulares.
      </p>
      {prontas < dados.mesas.length ? (
        <details className="mt-4 rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">
            Mesas que precisam de ajuste de acesso
          </summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {calculo.rotas
              .filter((r) => !r.pontos.length)
              .map((r) => (
                <Button
                  key={r.mesaId}
                  size="sm"
                  variant="outline"
                  onClick={() => setNumero(String(r.numero))}
                >
                  Mesa {r.numero}
                </Button>
              ))}
          </div>
        </details>
      ) : null}
    </Layout>
  );
}
