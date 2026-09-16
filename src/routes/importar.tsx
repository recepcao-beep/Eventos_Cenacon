import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Layout, SemEvento } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { lerRelatorioHits, textoDoPdf, type ProblemaImportacao } from "@/lib/hits";
import { textoExemploHits } from "@/lib/dadosExemplo";
import { mesclarApartamentos, useEstado, useEventoAtivo } from "@/lib/store";
import type { Apartamento } from "@/lib/tipos";
import { pessoasDoApto } from "@/lib/tipos";
import { toast } from "sonner";

export const Route = createFileRoute("/importar")({
  head: () => ({
    meta: [
      { title: "Importar hóspedes do HITS — Village Inn" },
      {
        name: "description",
        content:
          "Leia o relatório Hóspedes na casa em PDF ou texto colado, confira os registros e grave sem apagar reservas.",
      },
      { property: "og:title", content: "Importar hóspedes do HITS — Village Inn" },
      {
        property: "og:description",
        content: "Conferência antes de gravar e mesclagem segura da lista de hóspedes.",
      },
    ],
  }),
  component: Importar,
});

function Importar() {
  const estado = useEstado();
  const dados = useEventoAtivo();
  const [texto, setTexto] = useState("");
  const [previa, setPrevia] = useState<Apartamento[] | null>(null);
  const [problemas, setProblemas] = useState<ProblemaImportacao[]>([]);
  const [lendo, setLendo] = useState(false);

  function conferir(entrada: string) {
    const r = lerRelatorioHits(entrada);
    setPrevia(r.apartamentos);
    setProblemas(r.problemas);
    if (r.apartamentos.length === 0) toast.error("Nenhum apartamento reconhecido no texto");
  }

  if (!estado.hidratado) return <Layout>Carregando…</Layout>;
  if (!dados)
    return (
      <Layout>
        <SemEvento />
      </Layout>
    );

  const totalHospedes = previa?.reduce((s, a) => s + pessoasDoApto(a), 0) ?? 0;

  return (
    <Layout>
      <h1 className="mb-4 text-2xl font-semibold">Importação do HITS</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>1. Enviar o relatório</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Arquivo PDF “Hóspedes na casa”</p>
              <Input
                type="file"
                accept="application/pdf"
                disabled={lendo}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setLendo(true);
                  try {
                    const t = await textoDoPdf(f);
                    setTexto(t);
                    conferir(t);
                  } catch {
                    toast.error("Não foi possível ler o PDF. Cole o texto abaixo.");
                  } finally {
                    setLendo(false);
                  }
                }}
              />
              {lendo ? <p className="text-xs text-muted-foreground">Lendo o PDF…</p> : null}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Ou cole o texto do relatório</p>
              <Textarea
                rows={12}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={"Apto 101   Global G10000\n   Ana Paula Silva   (Titular)\n   Carlos Silva"}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => conferir(texto)} disabled={!texto.trim()}>
                Conferir registros
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const t = textoExemploHits();
                  setTexto(t);
                  conferir(t);
                }}
              >
                Usar exemplo (68 aptos / 223 hóspedes)
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Conferência antes de gravar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!previa ? (
              <p className="text-sm text-muted-foreground">
                Envie o PDF ou cole o texto para ver a conferência.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">{previa.length} apartamentos</Badge>
                  <Badge variant="secondary">{totalHospedes} hóspedes</Badge>
                  <Badge variant={problemas.length ? "destructive" : "outline"}>
                    {problemas.length} registros com problema
                  </Badge>
                </div>

                <div className="max-h-80 overflow-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted">
                      <tr>
                        <th className="p-2 text-left">Apto</th>
                        <th className="p-2 text-left">Titular</th>
                        <th className="p-2 text-left">Pessoas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previa.map((a, idx) => (
                        <tr key={a.numero} className="border-t">
                          <td className="p-2">
                            <Input
                              className="h-8 w-20"
                              value={a.numero}
                              onChange={(e) =>
                                setPrevia((p) =>
                                  p!.map((x, i) =>
                                    i === idx ? { ...x, numero: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="p-2">
                            <Input
                              className="h-8"
                              value={a.hospedes.find((h) => h.titular)?.nome ?? ""}
                              onChange={(e) =>
                                setPrevia((p) =>
                                  p!.map((x, i) =>
                                    i === idx
                                      ? {
                                          ...x,
                                          hospedes: x.hospedes.map((h) =>
                                            h.titular ? { ...h, nome: e.target.value } : h,
                                          ),
                                        }
                                      : x,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="p-2">{pessoasDoApto(a)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {problemas.length ? (
                  <div className="max-h-40 overflow-auto rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs">
                    {problemas.map((p, i) => (
                      <p key={i}>
                        Linha {p.linha}: {p.motivo} — “{p.texto}”
                      </p>
                    ))}
                  </div>
                ) : null}

                <Button
                  className="w-full"
                  onClick={() => {
                    const r = mesclarApartamentos(dados.evento.id, previa);
                    toast.success(
                      `Importação gravada: ${r.novos} novos, ${r.atualizados} atualizados, ${r.ausentes} para conferir. Nenhuma reserva foi apagada.`,
                    );
                    setPrevia(null);
                    setProblemas([]);
                  }}
                >
                  Confirmar e gravar importação
                </Button>
                <p className="text-xs text-muted-foreground">
                  A gravação mescla os dados: novos apartamentos entram, existentes são
                  atualizados e as reservas de mesa já feitas são preservadas.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
