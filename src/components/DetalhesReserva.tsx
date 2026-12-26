import type { CadeiraExtra, DadosEvento } from "@/lib/tipos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function DetalhesReserva({ dados, apartamentos, mesaIds, observacao, extras, onObservacao, onExtras }: {
  dados: DadosEvento; apartamentos: string[]; mesaIds: string[]; observacao: string;
  extras: CadeiraExtra[]; onObservacao: (v: string) => void; onExtras: (v: CadeiraExtra[]) => void;
}) {
  const mudar = (i: number, patch: Partial<CadeiraExtra>) => onExtras(extras.map((e, n) => n === i ? {...e, ...patch} : e));
  return <div className="mt-4 space-y-3">
    <label className="block space-y-1 text-sm">
      <span>Observações da reserva</span>
      <Textarea value={observacao} maxLength={2000} onChange={(e) => onObservacao(e.target.value)} placeholder="Ex.: acesso facilitado, aniversário, deixar corredor livre…" />
    </label>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-medium">Cadeiras extras e cadeirões</span>
      <div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={!apartamentos.length || !mesaIds.length} onClick={() => onExtras([...extras, { apartamento: apartamentos[0]!, mesaId: mesaIds[0]!, quantidade: 1, tipo: "cadeira" }])}>+ Cadeira extra</Button>
      <Button size="sm" variant="outline" disabled={!apartamentos.length || !mesaIds.length} onClick={() => onExtras([...extras, { apartamento: apartamentos[0]!, mesaId: mesaIds[0]!, quantidade: 1, tipo: "cadeirao" }])}>+ Cadeirão</Button>
      </div>
    </div>
    {!apartamentos.length || !mesaIds.length ? <p className="text-xs text-muted-foreground">Selecione o quarto e a mesa para adicionar cadeiras extras ou cadeirões.</p> : null}
    {extras.map((extra, i) => <div key={i} className="space-y-2 rounded-md border p-2">
      <div className="grid grid-cols-3 gap-2">
        <label className="min-w-0 text-xs">Tipo
          <select className="mt-1 h-8 w-full rounded border bg-background px-2" aria-label={`Tipo do item extra ${i+1}`} value={extra.tipo ?? "cadeira"} onChange={(e) => mudar(i, {tipo: e.target.value === "cadeirao" ? "cadeirao" : "cadeira"})}>
            <option value="cadeira">Cadeira</option>
            <option value="cadeirao">Cadeirão</option>
          </select>
        </label>
        <label className="min-w-0 text-xs">Quarto
          <select className="mt-1 h-8 w-full rounded border bg-background px-2" aria-label={`Quarto do item extra ${i+1}`} value={extra.apartamento} onChange={(e) => mudar(i, {apartamento:e.target.value})}>
            {apartamentos.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs">Mesa
          <select className="mt-1 h-8 w-full rounded border bg-background px-2" aria-label={`Mesa do item extra ${i+1}`} value={extra.mesaId} onChange={(e) => mudar(i, {mesaId:e.target.value})}>
            {mesaIds.map((id) => <option key={id} value={id}>{dados.mesas.find((m) => m.id === id)?.numero ?? "—"}</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs">Quantidade
          <Input className="h-8 min-w-0" aria-label={`Quantidade do item extra ${i+1}`} type="number" min={1} max={30} value={extra.quantidade} onChange={(e) => mudar(i, {quantidade: Math.min(30, Math.max(1, Math.floor(Number(e.target.value) || 1)))})} />
        </label>
        <Button size="sm" variant="ghost" aria-label={`Remover item extra ${i+1}`} onClick={() => onExtras(extras.filter((_, n) => n !== i))}>Remover</Button>
      </div>
    </div>)}
    <p className="text-xs text-muted-foreground">Cadeiras e cadeirões pertencem a esta reserva e contam como lugar, sem alterar o tamanho padrão da mesa.</p>
  </div>;
}
