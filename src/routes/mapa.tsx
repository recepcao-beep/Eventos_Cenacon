import { createFileRoute } from "@tanstack/react-router";
import { AVISO_EDICAO, aguardarSincronizacao } from "@/lib/nuvem";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { Legenda, MapaSalao, dimensoesMesa, encaixarNaGrade } from "@/components/MapaSalao";
import { enviarImagem } from "@/lib/imagens";
import { TicketTermico, imprimirTicket } from "@/components/Ticket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import {
  adicionarElemento,
  adicionarMesa,
  adicionarMesasEmGrade,
  alinharMesasEmGrade,
  aplicarMapaPadrao,
  atualizarElemento,
  moverGrupo,
  removerElementos,
  atualizarDetalhesReserva,
  atualizarMesa,
  cancelarReserva,
  criarReserva,
  definirConfig,
  desfazer,
  duplicarMesa,
  limparMapa,
  refazer,
  removerElemento,
  removerMesa,
  contarMesas,
  situacaoDasMesas,
  useEstado,
  useEventoAtivo,
  useHistorico,
} from "@/lib/store";
import { alternarSelecao, definirSelecao, useSelecao } from "@/lib/selecao";
import type {
  CoresMesa,
  CadeiraExtra,
  Elemento,
  Reserva,
  TemaMapa,
  TipoElemento,
} from "@/lib/tipos";
import { configSalao, preajusteTema, pessoasDoApto } from "@/lib/tipos";

import { publicarMesasEmReserva } from "@/lib/emReserva";
import { DetalhesReserva } from "@/components/DetalhesReserva";
import { normalizar } from "@/lib/utils";
import { Printer, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/mapa")({
  head: () => ({
    meta: [
      { title: "Mapa do salão — Ceia Village Inn" },
      {
        name: "description",
        content:
          "Mapa interativo do salão: monte mesas e referências, reserve para apartamentos e imprima o ticket térmico.",
      },
      { property: "og:title", content: "Mapa do salão — Ceia Village Inn" },
      {
        property: "og:description",
        content: "Editor com zoom e arrasto, reserva de mesas e emissão de tickets.",
      },
    ],
  }),
  component: Mapa,
});

const ELEMENTOS: Array<{ tipo: TipoElemento; texto: string; rotulo?: string }> = [
  { tipo: "palco", texto: "Palco" },
  { tipo: "buffet", texto: "Buffet" },
  { tipo: "bar", texto: "Bar" },
  { tipo: "banheiro", texto: "Banheiros" },
  { tipo: "entrada", texto: "Entrada" },
  { tipo: "saida", texto: "Saída" },
  { tipo: "escada", texto: "Escada" },
  { tipo: "divisoria", texto: "", rotulo: "Divisória" },
  { tipo: "texto", texto: "Texto" },
];

const NOMES_ELEMENTO: Record<TipoElemento, string> = {
  palco: "Palco",
  buffet: "Buffet",
  bar: "Bar",
  banheiro: "Banheiros",
  entrada: "Entrada",
  saida: "Saída",
  escada: "Escada",
  divisoria: "Divisória",
  texto: "Texto",
  imagem: "Imagem",
};

function CampoCor({
  rotulo,
  valor,
  onChange,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{rotulo}</span>
      <input
        type="color"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-12 cursor-pointer rounded border bg-transparent p-0.5"
        aria-label={rotulo}
      />
    </label>
  );
}

function CampoNumero({
  rotulo,
  valor,
  min,
  max,
  passo = 1,
  onChange,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  passo?: number;
  onChange: (v: number) => void;
}) {
  const ajustar = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  // O limite só vale ao terminar de digitar; antes, "120" virava "402" no meio do caminho.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const confirmar = () => {
    if (rascunho !== null && rascunho.trim() !== "" && Number.isFinite(Number(rascunho)))
      ajustar(Number(rascunho));
    setRascunho(null);
  };
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{rotulo}</span>
      <Button
        size="sm"
        variant="outline"
        className="size-9 p-0"
        aria-label={`Diminuir ${rotulo}`}
        onClick={() => ajustar(valor - passo)}
      >
        −
      </Button>
      <Input
        className="h-9 min-w-0 flex-1"
        aria-label={rotulo}
        min={min}
        max={max}
        step={passo}
        type="number"
        value={rascunho ?? valor}
        onChange={(e) => setRascunho(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirmar();
        }}
      />
      <Button
        size="sm"
        variant="outline"
        className="size-9 p-0"
        aria-label={`Aumentar ${rotulo}`}
        onClick={() => ajustar(valor + passo)}
      >
        +
      </Button>
    </div>
  );
}

function Mapa() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const selecao = useSelecao();
  const [modo, setModo] = useState<"operacao" | "editor">("operacao");
  const [mesasEscolhidas, setMesasEscolhidas] = useState<string[]>([]);
  const [mesaFoco, setMesaFoco] = useState<string | null>(null);
  const [elementoFoco, setElementoFoco] = useState<string | null>(null);
  const [elementosEscolhidos, setElementosEscolhidos] = useState<string[]>([]);
  const [ferramenta, setFerramenta] = useState<"selecionar" | "mover">("selecionar");
  const [observacao, setObservacao] = useState("");
  const [extras, setExtras] = useState<CadeiraExtra[]>([]);
  const [edicaoReserva, setEdicaoReserva] = useState<Reserva | null>(null);
  const [busca, setBusca] = useState("");
  const [ticket, setTicket] = useState<Reserva | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const inputImagem = useRef<HTMLInputElement>(null);
  const etapaHospedes = useRef<HTMLElement>(null);
  const etapaConfirmar = useRef<HTMLElement>(null);
  const [grade, setGrade] = useState(100);
  const [snap, setSnap] = useState(true);
  const [gradeVisivel, setGradeVisivel] = useState(true);
  const [bloco, setBloco] = useState({
    linhas: 6,
    colunas: 10,
    espacoX: 400,
    espacoY: 360,
    x0: 600,
    y0: 1000,
    cadeiras: 6,
    numeroInicial: 1,
    forma: "redonda" as "redonda" | "retangular",
  });

  const idAtivo = dados?.evento.id ?? null;
  const { podeDesfazer, podeRefazer } = useHistorico(idAtivo);

  const acaoDesfazer = useCallback(() => {
    if (!idAtivo) return;
    if (desfazer(idAtivo)) toast.success("Ação desfeita");
    else toast.message("Nada para desfazer");
  }, [idAtivo]);

  const acaoRefazer = useCallback(() => {
    if (!idAtivo) return;
    if (refazer(idAtivo)) toast.success("Ação refeita");
    else toast.message("Nada para refazer");
  }, [idAtivo]);

  useEffect(() => {
    if (modo !== "editor") return;
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target;
      if (
        alvo instanceof HTMLElement &&
        (alvo.isContentEditable || alvo.closest("input, textarea, select, [role='dialog']"))
      )
        return;
      if (
        e.key === "Delete" &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        idAtivo &&
        elementosEscolhidos.length > 0 &&
        !ticket
      ) {
        e.preventDefault();
        removerElementos(idAtivo, elementosEscolhidos);
        setElementosEscolhidos([]);
        setElementoFoco(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const tecla = e.key.toLowerCase();
      if (tecla === "z" && !e.shiftKey) {
        e.preventDefault();
        acaoDesfazer();
      } else if (tecla === "y" || (tecla === "z" && e.shiftKey)) {
        e.preventDefault();
        acaoRefazer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modo, acaoDesfazer, acaoRefazer, idAtivo, elementosEscolhidos, ticket]);

  useEffect(() => {
    setMesasEscolhidas([]);
    setElementosEscolhidos([]);
    setMesaFoco(null);
    setElementoFoco(null);
  }, [idAtivo, modo]);

  useEffect(() => {
    if (!idAtivo || modo !== "operacao") return;
    return publicarMesasEmReserva(idAtivo, mesasEscolhidas);
  }, [idAtivo, modo, mesasEscolhidas]);

  useEffect(() => {
    setObservacao("");
    setExtras([]);
    setEdicaoReserva(null);
    setTicket(null);
  }, [idAtivo]);

  const encontrados = useMemo(() => {
    if (!dados) return [];
    const q = normalizar(busca);
    const base = dados.apartamentos.filter((a) => a.situacao !== "nao_participa");
    if (!q) return base.filter((a) => a.situacao !== "alocado").slice(0, 20);
    return base
      .filter((a) => a.numero.includes(q) || a.hospedes.some((h) => normalizar(h.nome).includes(q)))
      .slice(0, 20);
  }, [dados, busca]);

  const mesas = dados?.mesas;
  const reservas = dados?.reservas;
  const situacao = useMemo(
    () => situacaoDasMesas({ mesas: mesas ?? [], reservas: reservas ?? [] }),
    [mesas, reservas],
  );
  const contagem = useMemo(() => contarMesas(situacao), [situacao]);
  const pessoasEscolhidas = (dados?.apartamentos ?? [])
    .filter((a) => selecao.includes(a.numero))
    .reduce((t, a) => t + pessoasDoApto(a), 0);
  const sugeridas = useMemo(
    () =>
      (mesas ?? [])
        .filter(
          (m) =>
            pessoasEscolhidas > 0 &&
            m.cadeiras >= pessoasEscolhidas &&
            situacao.get(m.id)?.status === "disponivel",
        )
        .map((m) => m.id),
    [mesas, situacao, pessoasEscolhidas],
  );

  if (!estado.hidratado) return <Carregando />;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  const eventoId = dados.evento.id;
  const cfg = configSalao(dados.config);
  const LARGURA = cfg.largura;
  const ALTURA = cfg.altura;
  const encaixarGrade = (v: number) => encaixarNaGrade(v, grade, snap, cfg.snapModo);

  async function adicionarImagem(arquivo: File) {
    try {
      const { id, largura, altura } = await enviarImagem(arquivo);
      const escala = Math.min(1, 600 / Math.max(largura, altura));
      adicionarElemento(eventoId, "imagem", arquivo.name, {
        imagemId: id,
        w: Math.max(60, Math.round(largura * escala)),
        h: Math.max(60, Math.round(altura * escala)),
        x: Math.round(cfg.largura / 2),
        y: Math.round(cfg.altura / 2),
        opacidade: 1,
      });
      toast.success("Imagem adicionada ao salão.");
    } catch {
      toast.error("Não foi possível ler essa imagem.");
    }
  }
  const aptosSelecionados = dados.apartamentos.filter((a) => selecao.includes(a.numero));
  const pessoas = pessoasEscolhidas;
  const escolhidas = mesasEscolhidas.flatMap((id) => dados.mesas.find((m) => m.id === id) ?? []);
  const extrasAtivos = extras.filter(
    (e) => selecao.includes(e.apartamento) && mesasEscolhidas.includes(e.mesaId),
  );
  const totalExtras = extrasAtivos.reduce((s, e) => s + e.quantidade, 0);
  const capacidade =
    totalExtras +
    mesasEscolhidas.reduce((s, id) => s + (dados.mesas.find((m) => m.id === id)?.cadeiras ?? 0), 0);
  const responsavel = aptosSelecionados[0]?.hospedes.find((h) => h.titular)?.nome ?? "";
  const mesaAtual = dados.mesas.find((m) => m.id === mesaFoco) ?? null;
  const elementoAtual: Elemento | null = dados.elementos.find((e) => e.id === elementoFoco) ?? null;

  async function confirmarReserva() {
    if (!dados || confirmando) return;
    if (!selecao.length) {
      toast.error("Selecione ao menos um apartamento");
      return;
    }
    if (!escolhidas.length) {
      toast.error("Escolha ao menos uma mesa");
      return;
    }
    if (pessoas > capacidade) {
      toast.error(`Capacidade insuficiente: ${pessoas} pessoas para ${capacidade} cadeiras.`);
      return;
    }
    const limpar = () => {
      setObservacao("");
      setExtras([]);
      setMesasEscolhidas([]);
      definirSelecao([]);
    };
    setConfirmando(true);
    let reserva: Reserva | null = null;
    try {
      reserva = criarReserva(eventoId, {
        mesaIds: escolhidas.map((m) => m.id),
        apartamentos: [...selecao],
        responsavel,
        pessoas,
        observacao,
        cadeirasExtras: extrasAtivos,
      });
      if (!reserva) {
        toast.error("Uma das mesas já pertence a outra reserva");
        return;
      }
      await aguardarSincronizacao();
      if (capacidade > pessoas)
        toast.success(
          `Reserva confirmada com ${capacidade - pessoas === 1 ? "1 lugar" : `${capacidade - pessoas} lugares`} sobrando.`,
        );
      else toast.success("Reserva confirmada. A mesa ficou bloqueada por inteiro.");
      setTicket(reserva);
      limpar();
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : "A reserva não foi confirmada na nuvem.";
      if (reserva) {
        // Já está guardada neste aparelho; manter a seleção levaria a confirmar duas vezes.
        limpar();
        toast.warning(`${reserva.codigo}: ${mensagem}`, { duration: 10000 });
      } else toast.error(mensagem, { id: AVISO_EDICAO });
    } finally {
      setConfirmando(false);
    }
  }

  const progresso =
    modo === "operacao" && (selecao.length > 0 || escolhidas.length > 0)
      ? [
          escolhidas.length
            ? `Mesa ${escolhidas.map((m) => m.numero).join(", ")}`
            : "Escolha a mesa",
          selecao.length ? `Apto ${selecao.join(", ")}` : "Escolha o apartamento",
        ]
      : null;

  return (
    <Layout>
      <div
        className={`grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:pb-0 xl:grid-cols-[minmax(0,1fr)_380px] ${progresso ? "pb-20" : ""}`}
      >
        <div className="min-w-0 lg:sticky lg:top-20">
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Tabs value={modo} onValueChange={(v) => setModo(v as typeof modo)}>
              <TabsList>
                <TabsTrigger value="operacao">Reservar mesas</TabsTrigger>
                <TabsTrigger value="editor">Editar salão</TabsTrigger>
              </TabsList>
            </Tabs>
            <Legenda className="sm:ml-auto" cores={cfg.cores} contagem={contagem} />
          </div>

          {modo === "editor" ? (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-2 text-sm">
              <Button
                size="sm"
                variant={ferramenta === "selecionar" ? "default" : "outline"}
                onClick={() => setFerramenta("selecionar")}
              >
                Selecionar área
              </Button>
              <Button
                size="sm"
                variant={ferramenta === "mover" ? "default" : "outline"}
                onClick={() => setFerramenta("mover")}
              >
                Mover mapa
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMesasEscolhidas([]);
                  setElementosEscolhidos([]);
                  setMesaFoco(null);
                  setElementoFoco(null);
                }}
              >
                Limpar seleção
              </Button>
              <span className="font-medium">Grade</span>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={gradeVisivel}
                  onCheckedChange={(v) => setGradeVisivel(Boolean(v))}
                />
                Mostrar grade
              </label>
              <label className="flex items-center gap-2">
                <Checkbox checked={snap} onCheckedChange={(v) => setSnap(Boolean(v))} />
                Encaixe magnético
              </label>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Célula</span>
                {[50, 100, 200].map((g) => (
                  <Button
                    key={g}
                    size="sm"
                    variant={grade === g ? "default" : "outline"}
                    className="h-7 px-2"
                    onClick={() => setGrade(g)}
                  >
                    {g}px
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Encaixar em</span>
                {(
                  [
                    { v: "intersecao", r: "Interseção" },
                    { v: "centro", r: "Centro da célula" },
                  ] as const
                ).map((o) => (
                  <Button
                    key={o.v}
                    size="sm"
                    variant={cfg.snapModo === o.v ? "default" : "outline"}
                    className="h-7 px-2"
                    onClick={() => definirConfig(eventoId, { snapModo: o.v })}
                  >
                    {o.r}
                  </Button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={!podeDesfazer}
                  onClick={acaoDesfazer}
                  title="Desfazer (Ctrl+Z)"
                >
                  ↶ Desfazer
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={!podeRefazer}
                  onClick={acaoRefazer}
                  title="Refazer (Ctrl+Y)"
                >
                  ↷ Refazer
                </Button>
                <span className="text-xs text-muted-foreground">
                  {mesasEscolhidas.length + elementosEscolhidos.length} item(ns) selecionado(s)
                </span>
              </div>
            </div>
          ) : null}

          <MapaSalao
            dados={dados}
            modo={modo}
            className={`h-[52dvh] min-h-80 ${modo === "editor" ? "lg:h-[calc(100dvh-20.5rem)]" : "lg:h-[calc(100dvh-13.5rem)]"}`}
            grade={grade}
            snap={snap}
            gradeVisivel={gradeVisivel}
            selecionadas={mesasEscolhidas}
            destacadas={modo === "operacao" ? sugeridas : []}
            elementosSelecionados={elementosEscolhidos}
            ferramenta={ferramenta}
            onSelecaoEditor={(mesas, elementos) => {
              setMesasEscolhidas(mesas);
              setElementosEscolhidos(elementos);
              setMesaFoco(mesas.length === 1 && !elementos.length ? mesas[0]! : null);
              setElementoFoco(elementos.length === 1 && !mesas.length ? elementos[0]! : null);
            }}
            onMoverGrupo={(itens, primeira) => moverGrupo(eventoId, itens, primeira)}
            onClickMesa={(mesa) => {
              setMesaFoco(mesa.id);
              setElementoFoco(null);
              if (modo !== "operacao") return;
              const status = situacao.get(mesa.id)?.status;
              if (status === "reservada" || status === "atencao") {
                const r = dados.reservas.find((x) => x.mesaIds.includes(mesa.id));
                if (r) setTicket(r);
                return;
              }
              if (mesa.bloqueada) {
                toast.error("Mesa marcada como indisponível");
                return;
              }
              setMesasEscolhidas((m) =>
                m.includes(mesa.id) ? m.filter((x) => x !== mesa.id) : [...m, mesa.id],
              );
            }}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            <span className="lg:hidden">
              Aproxime com dois dedos e arraste para andar pelo salão.
            </span>
            <span className="max-lg:hidden">
              Use a roda do mouse para aproximar e arraste para andar pelo salão.
            </span>
            {modo === "editor"
              ? " No editor: Shift/Ctrl + clique adiciona ou remove itens da seleção; arraste uma área vazia para selecionar. Arraste um item selecionado para mover o grupo. Alt + arrasto move o mapa. Elementos travados ficam no lugar. DEL exclui elementos; Ctrl+Z desfaz o movimento inteiro."
              : null}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:pr-2">
          {modo === "operacao" ? (
            <>
              <section ref={etapaHospedes} className="painel scroll-mt-20">
                <h2 className="titulo-secao mb-3">1. Hóspedes</h2>
                <Input
                  placeholder="Buscar apartamento ou nome"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
                <div className="mt-2 max-h-60 overflow-auto">
                  {encontrados.map((a) => (
                    <label
                      key={a.numero}
                      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-accent lg:min-h-9"
                    >
                      <Checkbox
                        checked={selecao.includes(a.numero)}
                        onCheckedChange={() => alternarSelecao(a.numero)}
                        disabled={a.situacao === "alocado"}
                      />
                      <span className="font-medium">{a.numero}</span>
                      <span className="truncate">{a.hospedes.find((h) => h.titular)?.nome}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {a.situacao === "alocado"
                          ? "já tem mesa"
                          : `${pessoasDoApto(a)} pessoa${pessoasDoApto(a) === 1 ? "" : "s"}`}
                      </span>
                    </label>
                  ))}
                  {encontrados.length === 0 ? (
                    <p className="p-2 text-sm text-muted-foreground">
                      {busca
                        ? "Nenhum apartamento com esse nome ou número."
                        : "Todos os apartamentos já têm mesa."}
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="painel">
                <h2 className="titulo-secao mb-3">2. Mesas</h2>
                <div className="flex flex-wrap gap-2">
                  {escolhidas.length ? (
                    escolhidas.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-label={`Tirar a mesa ${m.numero}`}
                        className="flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground"
                        onClick={() => setMesasEscolhidas((l) => l.filter((x) => x !== m.id))}
                      >
                        Mesa {m.numero} ({m.cadeiras} lugares)
                        <X className="size-4" />
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {pessoas
                        ? "As mesas com contorno claro comportam o grupo. Toque em uma delas."
                        : "Toque nas mesas livres do mapa."}
                    </p>
                  )}
                </div>
              </section>

              <section ref={etapaConfirmar} className="painel scroll-mt-20">
                <h2 className="titulo-secao mb-3">3. Confirmação</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Apartamentos</dt>
                  <dd className="font-semibold">{selecao.join(", ") || "Nenhum"}</dd>
                  <dt className="text-muted-foreground">Responsável</dt>
                  <dd className="font-semibold">{responsavel || "—"}</dd>
                  <dt className="text-muted-foreground">Pessoas</dt>
                  <dd className="font-semibold tabular-nums">
                    {pessoas} para {capacidade} cadeiras
                  </dd>
                </dl>
                {pessoas > capacidade && escolhidas.length ? (
                  <p className="mt-2 text-sm text-destructive">
                    Faltam {pessoas - capacidade} lugares.
                  </p>
                ) : null}
                {capacidade > pessoas && escolhidas.length && pessoas > 0 ? (
                  <p className="mt-2 text-sm text-primary">
                    {capacidade - pessoas === 1
                      ? "Sobrará 1 lugar"
                      : `Sobrarão ${capacidade - pessoas} lugares`}{" "}
                    (a mesa fica bloqueada por inteiro).
                  </p>
                ) : null}
                <DetalhesReserva
                  dados={dados}
                  apartamentos={selecao}
                  mesaIds={mesasEscolhidas}
                  observacao={observacao}
                  extras={extrasAtivos}
                  onObservacao={setObservacao}
                  onExtras={setExtras}
                />
                <Button
                  className="mt-4 h-12 w-full text-base"
                  disabled={confirmando}
                  onClick={() => void confirmarReserva()}
                >
                  {confirmando ? "Confirmando…" : "Confirmar reserva"}
                </Button>
              </section>

              <section className="painel">
                <h2 className="titulo-secao mb-3">Reservas do evento ({dados.reservas.length})</h2>
                <div className="max-h-80 divide-y overflow-auto">
                  {dados.reservas.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma reserva ainda.</p>
                  ) : (
                    [...dados.reservas].reverse().map((r) => (
                      <div key={r.id} className="py-3 text-sm first:pt-0">
                        <p className="flex justify-between gap-2 font-semibold">
                          <span>
                            Mesa{" "}
                            {r.mesaIds
                              .map((id) => dados.mesas.find((m) => m.id === id)?.numero)
                              .join(", ")}
                          </span>
                          <span className="font-normal text-muted-foreground">{r.codigo}</span>
                        </p>
                        <p className="text-muted-foreground">
                          {r.responsavel}, apto {r.apartamentos.join(", ")}, {r.pessoas} pessoas
                        </p>
                        {r.observacao ? (
                          <p className="mt-2 whitespace-pre-wrap break-words">{r.observacao}</p>
                        ) : null}
                        {(r.cadeirasExtras ?? []).map((e, i) => (
                          <p key={i} className="text-xs">
                            +{e.quantidade} cadeira(s) · Quarto {e.apartamento} · Mesa{" "}
                            {dados.mesas.find((m) => m.id === e.mesaId)?.numero}
                          </p>
                        ))}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setEdicaoReserva({
                                ...r,
                                cadeirasExtras: [...(r.cadeirasExtras ?? [])],
                              })
                            }
                          >
                            Editar detalhes
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setTicket(r)}>
                            Ticket
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              if (confirm(`Cancelar a reserva ${r.codigo}?`))
                                cancelarReserva(eventoId, r.id);
                            }}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="painel">
                <h2 className="titulo-secao mb-3">Montagem do salão</h2>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => adicionarMesa(eventoId)}>
                    + Mesa redonda
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => adicionarMesa(eventoId, { forma: "retangular", cadeiras: 8 })}
                  >
                    + Mesa retangular
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (
                        !dados.mesas.length ||
                        confirm(
                          `Trocar o salão atual pelo mapa oficial?${dados.reservas.length ? ` As ${dados.reservas.length} reservas deste evento serão apagadas.` : ""}`,
                        )
                      )
                        aplicarMapaPadrao(eventoId);
                    }}
                  >
                    Mapa Oficial Village Inn
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (
                        confirm(
                          `Esvaziar o salão?${dados.reservas.length ? ` As ${dados.reservas.length} reservas deste evento serão apagadas.` : ""}`,
                        )
                      )
                        limparMapa(eventoId);
                    }}
                  >
                    Salão vazio
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ELEMENTOS.map((el) => (
                    <Button
                      key={el.tipo}
                      size="sm"
                      variant="secondary"
                      onClick={() => adicionarElemento(eventoId, el.tipo, el.texto)}
                    >
                      + {el.rotulo ?? el.texto}
                    </Button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Clique em uma mesa ou em um elemento do mapa para editar tamanho, rotação e
                  posição. Tudo é salvo na hora, inclusive na tela da TV.
                </p>
              </section>

              <section className="space-y-3 painel text-sm">
                <h2 className="titulo-secao">Salão: tema, tamanho, cores e imagens</h2>
                <CampoNumero
                  rotulo="Fundo (%)"
                  valor={Math.round(cfg.opacidadePlanta * 100)}
                  min={0}
                  max={100}
                  passo={5}
                  onChange={(v) => definirConfig(eventoId, { opacidadePlanta: v / 100 })}
                />
                <p className="text-xs text-muted-foreground">
                  Planta do salão em segundo plano. Use 0% para ocultar.
                </p>
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Tema visual</p>
                  <div className="flex gap-2">
                    {(
                      [
                        ["escuro", "Escuro (operacional)"],
                        ["classico", "Clássico creme"],
                      ] as Array<[TemaMapa, string]>
                    ).map(([t, rotulo]) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={cfg.tema === t ? "default" : "outline"}
                        onClick={() => definirConfig(eventoId, preajusteTema(t))}
                      >
                        {rotulo}
                      </Button>
                    ))}
                  </div>
                </div>
                <CampoNumero
                  rotulo="Largura do salão"
                  valor={LARGURA}
                  min={1000}
                  max={12000}
                  passo={100}
                  onChange={(largura) => definirConfig(eventoId, { largura })}
                />
                <CampoNumero
                  rotulo="Altura do salão"
                  valor={ALTURA}
                  min={800}
                  max={8000}
                  passo={100}
                  onChange={(altura) => definirConfig(eventoId, { altura })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <CampoCor
                    rotulo="Fundo"
                    valor={cfg.corFundo}
                    onChange={(corFundo) => definirConfig(eventoId, { corFundo })}
                  />
                  <CampoCor
                    rotulo="Grade"
                    valor={cfg.corGrade}
                    onChange={(corGrade) => definirConfig(eventoId, { corGrade })}
                  />
                  {(
                    [
                      ["disponivel", "Mesa livre"],
                      ["atencao", "Atenção"],
                      ["indisponivel", "Indisponível"],
                    ] as Array<[keyof CoresMesa, string]>
                  ).map(([chave, rotulo]) => (
                    <CampoCor
                      key={chave}
                      rotulo={rotulo}
                      valor={cfg.cores[chave]}
                      onChange={(cor) =>
                        definirConfig(eventoId, { cores: { [chave]: cor } as Partial<CoresMesa> })
                      }
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => inputImagem.current?.click()}>
                    + Imagem PNG
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      definirConfig(eventoId, {
                        ...preajusteTema(cfg.tema),
                      })
                    }
                  >
                    Restaurar cores
                  </Button>
                  <input
                    ref={inputImagem}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const arquivo = e.target.files?.[0];
                      e.target.value = "";
                      if (arquivo) void adicionarImagem(arquivo);
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  As imagens enviadas viram elementos do mapa: podem ser movidas, redimensionadas,
                  giradas e aparecem também na tela da TV.
                </p>
              </section>

              <section className="space-y-2 painel text-sm">
                <h2 className="titulo-secao">Gerador de matriz de mesas</h2>
                <CampoNumero
                  rotulo="Linhas"
                  valor={bloco.linhas}
                  min={1}
                  max={30}
                  onChange={(linhas) => setBloco((b) => ({ ...b, linhas }))}
                />
                <CampoNumero
                  rotulo="Colunas"
                  valor={bloco.colunas}
                  min={1}
                  max={40}
                  onChange={(colunas) => setBloco((b) => ({ ...b, colunas }))}
                />
                <CampoNumero
                  rotulo="Espaço X"
                  valor={bloco.espacoX}
                  min={grade}
                  max={1000}
                  passo={grade}
                  onChange={(espacoX) => setBloco((b) => ({ ...b, espacoX }))}
                />
                <CampoNumero
                  rotulo="Espaço Y"
                  valor={bloco.espacoY}
                  min={grade}
                  max={1000}
                  passo={grade}
                  onChange={(espacoY) => setBloco((b) => ({ ...b, espacoY }))}
                />
                <CampoNumero
                  rotulo="Início X"
                  valor={bloco.x0}
                  min={40}
                  max={LARGURA - 40}
                  passo={grade}
                  onChange={(x0) => setBloco((b) => ({ ...b, x0 }))}
                />
                <CampoNumero
                  rotulo="Início Y"
                  valor={bloco.y0}
                  min={40}
                  max={ALTURA - 40}
                  passo={grade}
                  onChange={(y0) => setBloco((b) => ({ ...b, y0 }))}
                />
                <CampoNumero
                  rotulo="Cadeiras"
                  valor={bloco.cadeiras}
                  min={1}
                  max={24}
                  onChange={(cadeiras) => setBloco((b) => ({ ...b, cadeiras }))}
                />
                <CampoNumero
                  rotulo="Nº inicial"
                  valor={bloco.numeroInicial}
                  min={1}
                  max={999}
                  onChange={(numeroInicial) => setBloco((b) => ({ ...b, numeroInicial }))}
                />
                <div className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-xs text-muted-foreground">Formato</span>
                  <Button
                    size="sm"
                    variant={bloco.forma === "redonda" ? "default" : "outline"}
                    onClick={() => setBloco((b) => ({ ...b, forma: "redonda" }))}
                  >
                    Redonda
                  </Button>
                  <Button
                    size="sm"
                    variant={bloco.forma === "retangular" ? "default" : "outline"}
                    onClick={() => setBloco((b) => ({ ...b, forma: "retangular" }))}
                  >
                    Retangular
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {bloco.linhas * bloco.colunas} mesas ·{" "}
                  {bloco.linhas * bloco.colunas * bloco.cadeiras} lugares
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => {
                      const total = bloco.linhas * bloco.colunas;
                      if (total > 180) {
                        toast.error("Máximo de 180 mesas por bloco.");
                        return;
                      }
                      const criadas = adicionarMesasEmGrade(eventoId, {
                        ...bloco,
                        x0: encaixarGrade(bloco.x0),
                        y0: encaixarGrade(bloco.y0),
                        espacoX: encaixarGrade(bloco.espacoX),
                        espacoY: encaixarGrade(bloco.espacoY),
                      });
                      toast.success(`${criadas} mesas geradas em grade.`);
                    }}
                  >
                    Gerar bloco
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      alinharMesasEmGrade(eventoId, mesasEscolhidas, {
                        colunas: bloco.colunas,
                        espacoX: encaixarGrade(bloco.espacoX),
                        espacoY: encaixarGrade(bloco.espacoY),
                        x0: encaixarGrade(bloco.x0),
                        y0: encaixarGrade(bloco.y0),
                      });
                      toast.success(
                        mesasEscolhidas.length
                          ? "Mesas selecionadas alinhadas."
                          : "Todas as mesas foram alinhadas em grade.",
                      );
                    }}
                  >
                    Alinhar {mesasEscolhidas.length ? "selecionadas" : "todas"}
                  </Button>
                  {mesasEscolhidas.length ? (
                    <Button size="sm" variant="ghost" onClick={() => setMesasEscolhidas([])}>
                      Limpar seleção
                    </Button>
                  ) : null}
                </div>
              </section>

              {mesaAtual ? (
                <section className="order-first space-y-2 painel text-sm">
                  <h2 className="titulo-secao">Mesa {mesaAtual.numero}</h2>

                  <CampoNumero
                    rotulo="Número"
                    valor={mesaAtual.numero}
                    min={1}
                    max={999}
                    onChange={(numero) => atualizarMesa(eventoId, mesaAtual.id, { numero })}
                  />
                  <CampoNumero
                    rotulo="Cadeiras"
                    valor={mesaAtual.cadeiras}
                    min={1}
                    max={24}
                    onChange={(cadeiras) => atualizarMesa(eventoId, mesaAtual.id, { cadeiras })}
                  />

                  {mesaAtual.forma === "redonda" ? (
                    <CampoNumero
                      rotulo="Diâmetro"
                      valor={dimensoesMesa(mesaAtual).raio * 2}
                      min={40}
                      max={300}
                      passo={10}
                      onChange={(d) => atualizarMesa(eventoId, mesaAtual.id, { raio: d / 2 })}
                    />
                  ) : (
                    <>
                      <CampoNumero
                        rotulo="Largura"
                        valor={dimensoesMesa(mesaAtual).w}
                        min={40}
                        max={600}
                        passo={10}
                        onChange={(w) => atualizarMesa(eventoId, mesaAtual.id, { w })}
                      />
                      <CampoNumero
                        rotulo="Altura"
                        valor={dimensoesMesa(mesaAtual).h}
                        min={30}
                        max={300}
                        passo={10}
                        onChange={(h) => atualizarMesa(eventoId, mesaAtual.id, { h })}
                      />
                    </>
                  )}

                  <CampoNumero
                    rotulo="Rotação"
                    valor={mesaAtual.rot}
                    min={0}
                    max={359}
                    passo={15}
                    onChange={(rot) => atualizarMesa(eventoId, mesaAtual.id, { rot: rot % 360 })}
                  />
                  <CampoNumero
                    rotulo="Posição X"
                    valor={mesaAtual.x}
                    min={20}
                    max={LARGURA - 20}
                    passo={10}
                    onChange={(x) => atualizarMesa(eventoId, mesaAtual.id, { x })}
                  />
                  <CampoNumero
                    rotulo="Posição Y"
                    valor={mesaAtual.y}
                    min={20}
                    max={ALTURA - 20}
                    passo={10}
                    onChange={(y) => atualizarMesa(eventoId, mesaAtual.id, { y })}
                  />

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        atualizarMesa(eventoId, mesaAtual.id, {
                          forma: mesaAtual.forma === "redonda" ? "retangular" : "redonda",
                        })
                      }
                    >
                      {mesaAtual.forma === "redonda" ? "Tornar retangular" : "Tornar redonda"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => duplicarMesa(eventoId, mesaAtual.id)}
                    >
                      Duplicar
                    </Button>
                    <Button
                      size="sm"
                      variant={mesaAtual.bloqueada ? "default" : "outline"}
                      onClick={() =>
                        atualizarMesa(eventoId, mesaAtual.id, { bloqueada: !mesaAtual.bloqueada })
                      }
                    >
                      {mesaAtual.bloqueada ? "Liberar" : "Marcar indisponível"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const reserva = dados.reservas.find((r) =>
                          r.mesaIds.includes(mesaAtual.id),
                        );
                        if (
                          reserva &&
                          !confirm(
                            `A mesa ${mesaAtual.numero} está reservada para ${reserva.responsavel}. Excluir mesmo assim?`,
                          )
                        )
                          return;
                        removerMesa(eventoId, mesaAtual.id);
                        setMesaFoco(null);
                      }}
                    >
                      Excluir mesa
                    </Button>
                  </div>
                </section>
              ) : null}

              {elementoAtual ? (
                <section className="order-first space-y-2 painel text-sm">
                  <h2 className="titulo-secao">
                    Elemento do salão · {NOMES_ELEMENTO[elementoAtual.tipo]}
                  </h2>
                  <Input
                    className="h-8"
                    value={elementoAtual.texto}
                    placeholder="Texto exibido no mapa"
                    onChange={(e) =>
                      atualizarElemento(eventoId, elementoAtual.id, { texto: e.target.value })
                    }
                  />
                  {elementoAtual.tipo === "imagem" ? (
                    <div className="space-y-2 rounded-md bg-muted p-3">
                      <p className="text-xs font-medium">Escala proporcional</p>
                      <div className="grid grid-cols-2 gap-2">
                        {[0.8, 1.25].map((fator) => (
                          <Button
                            key={fator}
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const escala = Math.min(
                                4000 / elementoAtual.w,
                                3000 / elementoAtual.h,
                                Math.max(10 / elementoAtual.w, 10 / elementoAtual.h, fator),
                              );
                              atualizarElemento(eventoId, elementoAtual.id, {
                                w: elementoAtual.w * escala,
                                h: elementoAtual.h * escala,
                              });
                            }}
                          >
                            {fator < 1 ? "− Diminuir" : "+ Aumentar"}
                          </Button>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Mantém a proporção da imagem. DEL exclui; Ctrl+Z desfaz.
                      </p>
                    </div>
                  ) : null}
                  <CampoNumero
                    rotulo="Largura"
                    valor={elementoAtual.w}
                    min={10}
                    max={elementoAtual.tipo === "imagem" ? 4000 : 900}
                    passo={10}
                    onChange={(w) => atualizarElemento(eventoId, elementoAtual.id, { w })}
                  />
                  <CampoNumero
                    rotulo="Altura"
                    valor={elementoAtual.h}
                    min={10}
                    max={elementoAtual.tipo === "imagem" ? 3000 : 700}
                    passo={10}
                    onChange={(h) => atualizarElemento(eventoId, elementoAtual.id, { h })}
                  />
                  {elementoAtual.tipo === "imagem" ? (
                    <CampoNumero
                      rotulo="Opacidade (%)"
                      valor={Math.round((elementoAtual.opacidade ?? 1) * 100)}
                      min={10}
                      max={100}
                      passo={5}
                      onChange={(v) =>
                        atualizarElemento(eventoId, elementoAtual.id, { opacidade: v / 100 })
                      }
                    />
                  ) : null}
                  <CampoNumero
                    rotulo="Rotação"
                    valor={elementoAtual.rot}
                    min={0}
                    max={359}
                    passo={15}
                    onChange={(rot) =>
                      atualizarElemento(eventoId, elementoAtual.id, { rot: rot % 360 })
                    }
                  />
                  <CampoNumero
                    rotulo="Posição X"
                    valor={elementoAtual.x}
                    min={20}
                    max={LARGURA - 20}
                    passo={10}
                    onChange={(x) => atualizarElemento(eventoId, elementoAtual.id, { x })}
                  />
                  <CampoNumero
                    rotulo="Posição Y"
                    valor={elementoAtual.y}
                    min={20}
                    max={ALTURA - 20}
                    passo={10}
                    onChange={(y) => atualizarElemento(eventoId, elementoAtual.id, { y })}
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant={elementoAtual.travado ? "default" : "outline"}
                      onClick={() =>
                        atualizarElemento(eventoId, elementoAtual.id, {
                          travado: !elementoAtual.travado,
                        })
                      }
                    >
                      {elementoAtual.travado ? "Destravar" : "Travar"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        adicionarElemento(eventoId, elementoAtual.tipo, elementoAtual.texto, {
                          x: Math.min(LARGURA - 20, elementoAtual.x + 40),
                          y: Math.min(ALTURA - 20, elementoAtual.y + 40),
                          w: elementoAtual.w,
                          h: elementoAtual.h,
                          rot: elementoAtual.rot,
                          imagemId: elementoAtual.imagemId,
                          opacidade: elementoAtual.opacidade,
                        })
                      }
                    >
                      Duplicar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        removerElemento(eventoId, elementoAtual.id);
                        setElementoFoco(null);
                      }}
                    >
                      Excluir
                    </Button>
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </div>

      {progresso ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-3 border-t border-primary/40 bg-accent px-4 py-2.5 lg:hidden print:hidden">
          <p className="min-w-0 flex-1 text-sm">
            {progresso.map((t) => (
              <span key={t} className="block truncate first:font-semibold">
                {t}
              </span>
            ))}
          </p>
          <Button
            onClick={() =>
              (selecao.length ? etapaConfirmar : etapaHospedes).current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              })
            }
          >
            {selecao.length ? "Conferir reserva" : "Escolher hóspede"}
          </Button>
        </div>
      ) : null}

      {edicaoReserva ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar reserva"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border bg-popover p-5">
            <h2 className="titulo-secao">Detalhes da reserva {edicaoReserva.codigo}</h2>
            <DetalhesReserva
              dados={dados}
              apartamentos={edicaoReserva.apartamentos}
              mesaIds={edicaoReserva.mesaIds}
              observacao={edicaoReserva.observacao ?? ""}
              extras={edicaoReserva.cadeirasExtras ?? []}
              onObservacao={(observacao) => setEdicaoReserva({ ...edicaoReserva, observacao })}
              onExtras={(cadeirasExtras) => setEdicaoReserva({ ...edicaoReserva, cadeirasExtras })}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEdicaoReserva(null)}>
                Voltar
              </Button>
              <Button
                onClick={async () => {
                  try {
                    atualizarDetalhesReserva(
                      eventoId,
                      edicaoReserva.id,
                      edicaoReserva.observacao ?? "",
                      edicaoReserva.cadeirasExtras ?? [],
                    );
                    await aguardarSincronizacao();
                    setEdicaoReserva(null);
                    toast.success("Detalhes salvos");
                  } catch {
                    toast.error("Os detalhes ainda não foram confirmados na nuvem.");
                  }
                }}
              >
                Salvar detalhes
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {ticket ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 print:static print:bg-transparent print:p-0">
          <div className="max-h-[90vh] overflow-auto rounded-xl bg-white p-4 text-black shadow-xl print:block print:shadow-none">
            <TicketTermico dados={dados} reserva={ticket} />
            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <Button
                variant="outline"
                className="border-black/20 bg-white text-black hover:bg-black/5 hover:text-black"
                onClick={() => setTicket(null)}
              >
                Fechar
              </Button>
              <Button onClick={() => imprimirTicket(eventoId, ticket.id)}>
                <Printer />
                {ticket.impressoes > 0 ? "Reimprimir ticket" : "Imprimir ticket"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
