import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  criarEvento,
  duplicarEvento,
  encerrarEvento,
  excluirEvento,
  exportarBackup,
  importarBackup,
  selecionarEvento,
  useEstado,
} from "@/lib/store";
import { toast } from "sonner";

import { quando } from "@/lib/tipos";

export const Route = createFileRoute("/eventos")({
  head: () => ({
    meta: [
      { title: "Reservas da Ceia — Hotel Village Inn" },
      {
        name: "description",
        content:
          "Aplicativo de reservas de mesas da Ceia do Hotel Village Inn: eventos, hóspedes, mapa do salão, TV e ticket térmico.",
      },
      { property: "og:title", content: "Reservas da Ceia — Hotel Village Inn" },
      {
        property: "og:description",
        content: "Organize hóspedes, mesas, TV do salão e tickets da ceia em um só lugar.",
      },
    ],
  }),
  component: Inicio,
});

function Inicio() {
  const estado = useEstado();
  const navigate = useNavigate();
  const [nome, setNome] = useState("Ceia de Natal 2026");
  const [data, setData] = useState("2026-12-24");
  const [hora, setHora] = useState("20:00");
  const [salao, setSalao] = useState("Salão Principal");
  const [usarMapaPadrao, setUsarMapaPadrao] = useState(true);
  const [comExemplo, setComExemplo] = useState(false);

  return (
    <Layout>
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Novo evento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="nome">Nome do evento</Label>
              <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="data">Data</Label>
                <Input
                  id="data"
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hora">Horário</Label>
                <Input
                  id="hora"
                  type="time"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="salao">Salão</Label>
              <Input id="salao" value={salao} onChange={(e) => setSalao(e.target.value)} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Usar mapa pronto</p>
                <p className="text-xs text-muted-foreground">
                  Salão montado com mesas, palco, buffet e bares.
                </p>
              </div>
              <Switch checked={usarMapaPadrao} onCheckedChange={setUsarMapaPadrao} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Carregar hóspedes de exemplo</p>
                <p className="text-xs text-muted-foreground">68 apartamentos e 223 hóspedes.</p>
              </div>
              <Switch checked={comExemplo} onCheckedChange={setComExemplo} />
            </div>
            <Button
              className="w-full"
              onClick={() => {
                if (!nome.trim()) {
                  toast.error("Informe o nome do evento");
                  return;
                }
                criarEvento({
                  nome: nome.trim(),
                  data,
                  hora,
                  salao,
                  usarMapaPadrao,
                  comExemplo,
                });
                toast.success("Evento criado");
                void navigate({ to: "/mapa" });
              }}
            >
              Criar evento
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Eventos cadastrados</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!estado.hidratado ? (
                <p className="text-sm text-muted-foreground">Carregando…</p>
              ) : estado.eventos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum evento ainda. Crie o primeiro no formulário “Novo evento”.
                </p>
              ) : (
                estado.eventos.map((d) => (
                  <div
                    key={d.evento.id}
                    className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
                  >
                    <div className="min-w-0 basis-56 grow">
                      <div className="flex flex-wrap items-center gap-1 font-medium">
                        {d.evento.nome}{" "}
                        {estado.eventoAtivoId === d.evento.id ? (
                          <Badge className="ml-1">Aberto agora</Badge>
                        ) : null}
                        {d.evento.encerrado ? (
                          <Badge variant="outline" className="ml-1">
                            Encerrado
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {quando(d.evento)}, {d.evento.salao}. {d.apartamentos.length} aptos,{" "}
                        {d.mesas.length} mesas, {d.reservas.length} reservas
                      </p>
                    </div>
                    <div className="ml-auto flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          selecionarEvento(d.evento.id);
                          void navigate({ to: "/mapa" });
                        }}
                      >
                        Abrir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => duplicarEvento(d.evento.id)}
                      >
                        Duplicar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => encerrarEvento(d.evento.id, !d.evento.encerrado)}
                      >
                        {d.evento.encerrado ? "Reabrir" : "Encerrar"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm("Excluir este evento e todas as suas reservas?"))
                            excluirEvento(d.evento.id);
                        }}
                      >
                        Excluir
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cópia de segurança</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                onClick={async () => {
                  const blob = new Blob([await exportarBackup()], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `ceia-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Salvar cópia
              </Button>
              <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border px-4 text-sm hover:bg-accent">
                Restaurar cópia
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const ok = await importarBackup(await f.text());
                    toast[ok ? "success" : "error"](ok ? "Cópia restaurada" : "Arquivo inválido");
                  }}
                />
              </label>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
