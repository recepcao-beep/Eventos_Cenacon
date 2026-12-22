import type { ConfigTicket } from "@/lib/tipos";
import { FONTES_TICKET, TICKET_PADRAO } from "@/lib/tipos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ALINHAMENTOS: { id: ConfigTicket["alinhamentoCorpo"]; nome: string }[] = [
  { id: "left", nome: "Esquerda" },
  { id: "center", nome: "Centro" },
  { id: "right", nome: "Direita" },
];

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="flex items-center gap-1">{children}</span>
    </label>
  );
}

function Numero({
  valor,
  passo = 1,
  min,
  max,
  aoMudar,
}: {
  valor: number;
  passo?: number;
  min: number;
  max: number;
  aoMudar: (v: number) => void;
}) {
  const limite = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(2))));
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => aoMudar(limite(valor - passo))}>
        –
      </Button>
      <Input
        className="h-8 w-20 text-center"
        value={valor}
        onChange={(e) => {
          const n = Number(e.target.value.replace(",", "."));
          if (!Number.isNaN(n)) aoMudar(limite(n));
        }}
      />
      <Button size="sm" variant="outline" onClick={() => aoMudar(limite(valor + passo))}>
        +
      </Button>
    </>
  );
}

function Grupo<T extends string>({
  valor,
  opcoes,
  aoMudar,
}: {
  valor: T;
  opcoes: { id: T; nome: string }[];
  aoMudar: (v: T) => void;
}) {
  return (
    <span className="flex flex-wrap gap-1">
      {opcoes.map((o) => (
        <Button
          key={o.id}
          size="sm"
          variant={valor === o.id ? "default" : "outline"}
          onClick={() => aoMudar(o.id)}
        >
          {o.nome}
        </Button>
      ))}
    </span>
  );
}

export function EditorTicket({
  cfg,
  aoMudar,
  aoRestaurar,
}: {
  cfg: ConfigTicket;
  aoMudar: (parcial: Partial<ConfigTicket>) => void;
  aoRestaurar: () => void;
}) {
  return (
    <div className="w-full max-w-md space-y-3 print:hidden">
      <h3 className="text-sm font-semibold">Aparência do ticket</h3>

      <label className="block text-sm">
        <span className="text-muted-foreground">Fonte</span>
        <select
          className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm"
          value={cfg.fonte}
          onChange={(e) => aoMudar({ fonte: e.target.value })}
        >
          {FONTES_TICKET.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
      </label>

      <Linha rotulo="Largura do papel (mm)">
        <Grupo
          valor={String(cfg.larguraMm)}
          opcoes={[
            { id: "58", nome: "58" },
            { id: "80", nome: "80" },
          ]}
          aoMudar={(v) => aoMudar({ larguraMm: Number(v) })}
        />
      </Linha>

      <Linha rotulo="Tamanho do texto">
        <Numero valor={cfg.tamanhoTexto} min={9} max={32} aoMudar={(v) => aoMudar({ tamanhoTexto: v })} />
      </Linha>
      <Linha rotulo="Tamanho do título">
        <Numero valor={cfg.tamanhoTitulo} min={10} max={40} aoMudar={(v) => aoMudar({ tamanhoTitulo: v })} />
      </Linha>
      <Linha rotulo="Número da mesa">
        <Numero valor={cfg.tamanhoMesa} min={20} max={140} passo={2} aoMudar={(v) => aoMudar({ tamanhoMesa: v })} />
      </Linha>
      <Linha rotulo="Entrelinha">
        <Numero valor={cfg.entrelinha} min={1} max={2.4} passo={0.05} aoMudar={(v) => aoMudar({ entrelinha: v })} />
      </Linha>
      <Linha rotulo="Espessura extra (px)">
        <Numero valor={cfg.robustez} min={0} max={0.8} passo={0.05} aoMudar={(v) => aoMudar({ robustez: v })} />
      </Linha>

      <Linha rotulo="Negrito">
        <Grupo
          valor={cfg.negrito ? "sim" : "nao"}
          opcoes={[
            { id: "sim", nome: "Sim" },
            { id: "nao", nome: "Não" },
          ]}
          aoMudar={(v) => aoMudar({ negrito: v === "sim" })}
        />
      </Linha>
      <Linha rotulo="Cabeçalho e rodapé">
        <Grupo
          valor={cfg.alinhamentoCabecalho}
          opcoes={ALINHAMENTOS}
          aoMudar={(v) => aoMudar({ alinhamentoCabecalho: v })}
        />
      </Linha>
      <Linha rotulo="Dados da reserva">
        <Grupo
          valor={cfg.alinhamentoCorpo}
          opcoes={ALINHAMENTOS}
          aoMudar={(v) => aoMudar({ alinhamentoCorpo: v })}
        />
      </Linha>

      <h3 className="pt-1 text-sm font-semibold">QR Code</h3>
      <Linha rotulo="Posição">
        <Grupo
          valor={cfg.qrPosicao}
          opcoes={[
            { id: "acima", nome: "Acima" },
            { id: "abaixo", nome: "Abaixo" },
            { id: "oculto", nome: "Sem QR" },
          ]}
          aoMudar={(v) => aoMudar({ qrPosicao: v })}
        />
      </Linha>
      <Linha rotulo="Alinhamento">
        <Grupo valor={cfg.qrAlinhamento} opcoes={ALINHAMENTOS} aoMudar={(v) => aoMudar({ qrAlinhamento: v })} />
      </Linha>
      <Linha rotulo="Tamanho (mm)">
        <Numero valor={cfg.qrTamanhoMm} min={15} max={70} aoMudar={(v) => aoMudar({ qrTamanhoMm: v })} />
      </Linha>

      <h3 className="pt-1 text-sm font-semibold">Textos</h3>
      <Input value={cfg.tituloTopo} onChange={(e) => aoMudar({ tituloTopo: e.target.value })} />
      <Input value={cfg.subtituloTopo} onChange={(e) => aoMudar({ subtituloTopo: e.target.value })} />
      <Input value={cfg.textoQr} onChange={(e) => aoMudar({ textoQr: e.target.value })} />
      <Input value={cfg.textoRodape} onChange={(e) => aoMudar({ textoRodape: e.target.value })} />

      <div className="flex gap-2 pt-1">
        <Button variant="outline" size="sm" onClick={aoRestaurar}>
          Restaurar padrão
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            aoMudar({
              ...TICKET_PADRAO,
              fonte: '"Arial Black", Arial, sans-serif',
              tamanhoTexto: 17,
              tamanhoTitulo: 21,
              robustez: 0.5,
              negrito: true,
            })
          }
        >
          Impressão extra forte
        </Button>
      </div>
    </div>
  );
}
