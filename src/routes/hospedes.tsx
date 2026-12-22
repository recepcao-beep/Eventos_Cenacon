import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Trash2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Carregando, Layout, SemEvento } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  adicionarApartamento,
  atualizarApartamento,
  definirSituacao,
  removerApartamentos,
  renomearApartamento,
  useEstado,
  useEventoAtivo,
} from "@/lib/store";
import { alternarSelecao, definirSelecao, useSelecao } from "@/lib/selecao";
import { pessoasDoApto, type Apartamento, type SituacaoApto } from "@/lib/tipos";

import { normalizar } from "@/lib/utils";

export const Route = createFileRoute("/hospedes")({
  head: () => ({
    meta: [
      { title: "Hóspedes na casa — Ceia Village Inn" },
      {
        name: "description",
        content:
          "Cadastre, edite e exclua apartamentos e hóspedes, agrupe famílias e acompanhe pendências da ceia.",
      },
      { property: "og:title", content: "Hóspedes na casa — Ceia Village Inn" },
      {
        property: "og:description",
        content: "Listagem por apartamento com titular, acompanhantes, PAX e busca rápida.",
      },
    ],
  }),
  component: Hospedes,
});

const ROTULOS: Record<SituacaoApto, string> = {
  pendente: "Pendente",
  alocado: "Alocado",
  nao_participa: "Não participa",
  conferir: "Conferir",
};

interface Rascunho {
  numero: string;
  global: string;
  titular: string;
  adultos: string;
  criancas: string;
  acompanhantes: string[];
  original: string | null;
}

const RASCUNHO_VAZIO: Rascunho = {
  numero: "",
  global: "",
  titular: "",
  adultos: "2",
  criancas: "0",
  acompanhantes: [],
  original: null,
};

function paraRascunho(a: Apartamento): Rascunho {
  return {
    numero: a.numero,
    global: a.global ?? "",
    titular: a.hospedes.find((h) => h.titular)?.nome ?? "",
    adultos: String(a.adultos ?? a.hospedes.length),
    criancas: String(a.criancas ?? 0),
    acompanhantes: a.hospedes.filter((h) => !h.titular).map((h) => h.nome),
    original: a.numero,
  };
}

function Hospedes() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const selecao = useSelecao();
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | SituacaoApto>("todos");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [novoAcompanhante, setNovoAcompanhante] = useState("");

  const lista = useMemo(() => {
    if (!dados) return [];
    const q = normalizar(busca);
    return dados.apartamentos.filter((a) => {
      if (filtro !== "todos" && a.situacao !== filtro) return false;
      if (!q) return true;
      return (
        a.numero.includes(q) ||
        normalizar(a.global ?? "").includes(q) ||
        a.hospedes.some((h) => normalizar(h.nome).includes(q))
      );
    });
  }, [dados, busca, filtro]);

  if (!estado.hidratado) return <Carregando />;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  const eventoId = dados.evento.id;
  const pessoasSelecionadas = dados.apartamentos
    .filter((a) => selecao.includes(a.numero))
    .reduce((s, a) => s + pessoasDoApto(a), 0);

  const todosMarcados = lista.length > 0 && lista.every((a) => marcados.includes(a.numero));

  function alternarMarcado(numero: string) {
    setMarcados((m) => (m.includes(numero) ? m.filter((n) => n !== numero) : [...m, numero]));
  }

  function alternarTodos() {
    setMarcados(todosMarcados ? [] : lista.map((a) => a.numero));
  }

  function excluirMarcados() {
    const alocados = marcados.filter(
      (n) => dados!.apartamentos.find((a) => a.numero === n)?.situacao === "alocado",
    );
    if (
      !window.confirm(
        `Excluir ${marcados.length} apartamento(s) e seus hóspedes?${
          alocados.length ? ` ${alocados.length} já tem mesa reservada.` : ""
        }`,
      )
    )
      return;
    removerApartamentos(eventoId, marcados);
    definirSelecao(selecao.filter((n) => !marcados.includes(n)));
    toast.success(`${marcados.length} apartamento(s) excluído(s).`);
    setMarcados([]);
  }

  function salvarRascunho() {
    if (!rascunho) return;
    const numero = rascunho.numero.trim();
    if (!numero) {
      toast.error("Informe o número do apartamento.");
      return;
    }
    const titular = rascunho.titular.trim();
    if (!titular) {
      toast.error("Informe o nome do titular.");
      return;
    }
    const duplicado =
      numero !== rascunho.original && dados!.apartamentos.some((a) => a.numero === numero);
    if (duplicado) {
      toast.error(`O apartamento ${numero} já existe.`);
      return;
    }
    const adultos = Math.max(0, Number(rascunho.adultos) || 0);
    const criancas = Math.max(0, Number(rascunho.criancas) || 0);
    const acompanhantes = rascunho.acompanhantes.map((n) => n.trim()).filter(Boolean);
    const hospedes = [
      { nome: titular, titular: true },
      ...acompanhantes.map((nome) => ({ nome, titular: false })),
    ];
    const total = Math.max(adultos + criancas, hospedes.length);
    while (hospedes.length < total) {
      hospedes.push({ nome: `Acompanhante ${hospedes.length + 1}`, titular: false });
    }
    const anterior = rascunho.original
      ? dados!.apartamentos.find((a) => a.numero === rascunho.original)
      : undefined;
    if (rascunho.original && rascunho.original !== numero) {
      renomearApartamento(eventoId, rascunho.original, numero);
    }
    const apto: Apartamento = {
      numero,
      global: rascunho.global.trim() || undefined,
      hospedes,
      situacao: anterior?.situacao ?? "pendente",
      observacao: anterior?.observacao,
      adultos,
      criancas,
    };
    if (anterior) {
      atualizarApartamento(eventoId, numero, apto);
    } else {
      adicionarApartamento(eventoId, apto);
    }
    toast.success(`Apartamento ${numero} salvo.`);
    setRascunho(null);
    setNovoAcompanhante("");
  }

  return (
    <Layout>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="titulo-pagina">Hóspedes</h1>
        <Input
          placeholder="Buscar por apartamento, nome ou global"
          className="max-w-md"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1">
          {(["todos", "pendente", "alocado", "nao_participa", "conferir"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filtro === f ? "default" : "outline"}
              onClick={() => setFiltro(f)}
            >
              {f === "todos" ? "Todos" : ROTULOS[f]}
            </Button>
          ))}
        </div>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setRascunho({ ...RASCUNHO_VAZIO });
            setNovoAcompanhante("");
          }}
        >
          <Plus className="mr-1 h-4 w-4" /> Novo apartamento
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-2.5">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={todosMarcados}
            onCheckedChange={alternarTodos}
            aria-label="Selecionar todos os apartamentos"
          />
          Selecionar todos ({lista.length})
        </label>
        <span className="text-sm text-muted-foreground">{marcados.length} marcado(s)</span>
        <Button
          size="sm"
          variant="destructive"
          disabled={marcados.length === 0}
          onClick={excluirMarcados}
        >
          <Trash2 className="mr-1 h-4 w-4" /> Excluir marcados
        </Button>
        {marcados.length ? (
          <Button size="sm" variant="ghost" onClick={() => setMarcados([])}>
            Limpar marcação
          </Button>
        ) : null}
      </div>

      {selecao.length ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-primary/50 bg-accent px-4 py-3">
          <span className="text-sm">
            Família selecionada: <b>{selecao.join(", ")}</b> · {pessoasSelecionadas} pessoas
          </span>
          <Button size="sm" onClick={() => void navigate({ to: "/mapa" })}>
            Escolher mesa no mapa
          </Button>
          <Button size="sm" variant="ghost" onClick={() => definirSelecao([])}>
            Limpar
          </Button>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((a) => {
          const reserva = dados.reservas.find((r) => r.apartamentos.includes(a.numero));
          const mesas = reserva
            ? reserva.mesaIds
                .map((id) => dados.mesas.find((m) => m.id === id)?.numero)
                .filter(Boolean)
                .join(", ")
            : null;
          return (
            <div
              key={a.numero}
              className="painel [contain-intrinsic-size:auto_170px] [content-visibility:auto]"
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={marcados.includes(a.numero)}
                  onCheckedChange={() => alternarMarcado(a.numero)}
                  aria-label={`Marcar apartamento ${a.numero} para exclusão`}
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold">Apto {a.numero}</span>
                    <Badge
                      variant={
                        a.situacao === "pendente"
                          ? "default"
                          : a.situacao === "conferir"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {ROTULOS[a.situacao]}
                    </Badge>
                    {mesas ? <Badge variant="outline">Mesa {mesas}</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm">
                    <b>{a.hospedes.find((h) => h.titular)?.nome}</b> (titular)
                  </p>
                  {a.hospedes.filter((h) => !h.titular).length ? (
                    <p className="text-sm text-muted-foreground">
                      {a.hospedes
                        .filter((h) => !h.titular)
                        .map((h) => h.nome)
                        .join(", ")}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {pessoasDoApto(a)} pessoas
                    {a.adultos !== undefined || a.criancas !== undefined
                      ? ` (${a.adultos ?? 0} adultos · ${a.criancas ?? 0} crianças)`
                      : ""}
                    {a.global ? ` · Global ${a.global}` : ""}
                    {a.observacao ? ` · ${a.observacao}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Checkbox
                        checked={selecao.includes(a.numero)}
                        onCheckedChange={() => alternarSelecao(a.numero)}
                        aria-label={`Selecionar apartamento ${a.numero} para reserva`}
                      />
                      Reservar junto
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRascunho(paraRascunho(a));
                        setNovoAcompanhante("");
                      }}
                    >
                      <Pencil className="mr-1 h-4 w-4" /> Editar
                    </Button>
                    {a.situacao !== "nao_participa" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={a.situacao === "alocado"}
                        onClick={() => definirSituacao(eventoId, a.numero, "nao_participa")}
                      >
                        Não participa
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => definirSituacao(eventoId, a.numero, "pendente")}
                      >
                        Voltar a pendente
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Excluir o apartamento ${a.numero}`}
                      onClick={() => {
                        if (!window.confirm(`Excluir o apartamento ${a.numero}?`)) return;
                        removerApartamentos(eventoId, [a.numero]);
                        toast.success(`Apartamento ${a.numero} excluído.`);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum apartamento encontrado.</p>
        ) : null}
      </div>

      <Dialog
        open={rascunho !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setRascunho(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {rascunho?.original ? `Editar apartamento ${rascunho.original}` : "Novo apartamento"}
            </DialogTitle>
          </DialogHeader>
          {rascunho ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Apartamento
                  <Input
                    value={rascunho.numero}
                    onChange={(e) => setRascunho({ ...rascunho, numero: e.target.value })}
                    placeholder="1203"
                  />
                </label>
                <label className="text-sm">
                  Global (opcional)
                  <Input
                    value={rascunho.global}
                    onChange={(e) => setRascunho({ ...rascunho, global: e.target.value })}
                  />
                </label>
              </div>
              <label className="block text-sm">
                Titular
                <Input
                  value={rascunho.titular}
                  onChange={(e) => setRascunho({ ...rascunho, titular: e.target.value })}
                  placeholder="Nome do titular"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Adultos (PAX 1º termo)
                  <Input
                    type="number"
                    min={0}
                    value={rascunho.adultos}
                    onChange={(e) => setRascunho({ ...rascunho, adultos: e.target.value })}
                  />
                </label>
                <label className="text-sm">
                  Crianças (PAX 2º termo)
                  <Input
                    type="number"
                    min={0}
                    value={rascunho.criancas}
                    onChange={(e) => setRascunho({ ...rascunho, criancas: e.target.value })}
                  />
                </label>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium">Acompanhantes</p>
                <div className="space-y-2">
                  {rascunho.acompanhantes.map((nome, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        value={nome}
                        onChange={(e) => {
                          const lista = [...rascunho.acompanhantes];
                          lista[i] = e.target.value;
                          setRascunho({ ...rascunho, acompanhantes: lista });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir acompanhante ${i + 1}`}
                        onClick={() =>
                          setRascunho({
                            ...rascunho,
                            acompanhantes: rascunho.acompanhantes.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Input
                      value={novoAcompanhante}
                      placeholder="Adicionar hóspede"
                      onChange={(e) => setNovoAcompanhante(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      onClick={() => {
                        const nome = novoAcompanhante.trim();
                        if (!nome) return;
                        setRascunho({
                          ...rascunho,
                          acompanhantes: [...rascunho.acompanhantes, nome],
                        });
                        setNovoAcompanhante("");
                      }}
                    >
                      Adicionar
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRascunho(null)}>
              Cancelar
            </Button>
            <Button onClick={salvarRascunho}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
