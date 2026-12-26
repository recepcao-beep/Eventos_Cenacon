import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DetalhesReserva } from "@/components/DetalhesReserva";
import { aguardarSincronizacao } from "@/lib/nuvem";
import { atualizarDetalhesReserva } from "@/lib/store";
import type { DadosEvento, Reserva } from "@/lib/tipos";

/** Janela para mudar observação, cadeiras extras e cadeirões de uma reserva já feita. */
export function EditarReserva({
  dados,
  reserva,
  onFechar,
}: {
  dados: DadosEvento;
  reserva: Reserva;
  onFechar: () => void;
}) {
  const [observacao, setObservacao] = useState(reserva.observacao ?? "");
  const [extras, setExtras] = useState([...(reserva.cadeirasExtras ?? [])]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editar reserva"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 print:hidden"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border bg-popover p-5">
        <h2 className="titulo-secao">Detalhes da reserva {reserva.codigo}</h2>
        <DetalhesReserva
          dados={dados}
          apartamentos={reserva.apartamentos}
          mesaIds={reserva.mesaIds}
          observacao={observacao}
          extras={extras}
          onObservacao={setObservacao}
          onExtras={setExtras}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button
            onClick={async () => {
              try {
                atualizarDetalhesReserva(dados.evento.id, reserva.id, observacao, extras);
                await aguardarSincronizacao();
                onFechar();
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
  );
}
