import { useMemo } from "react";
import { situacaoDasMesas } from "@/lib/store";
import { configSalao, type DadosEvento } from "@/lib/tipos";

/** Retrato leve do salão: um ponto por mesa, na posição e na cor do mapa. */
export function MiniSalao({ dados, className }: { dados: DadosEvento; className?: string }) {
  const { mesas, reservas, config } = dados;
  const cfg = configSalao(config);
  const situacao = useMemo(() => situacaoDasMesas({ mesas, reservas }), [mesas, reservas]);
  return (
    <svg
      viewBox={`0 0 ${cfg.largura} ${cfg.altura}`}
      role="img"
      aria-label="Situação das mesas no salão"
      className={className}
    >
      {dados.elementos
        .filter((e) => e.tipo !== "texto" && e.tipo !== "imagem")
        .map((e) => (
          <rect
            key={e.id}
            x={-e.w / 2}
            y={-e.h / 2}
            width={e.w}
            height={e.h}
            rx={16}
            transform={`translate(${e.x} ${e.y}) rotate(${e.rot})`}
            className="fill-foreground/10"
          />
        ))}
      {mesas.map((m) => (
        <circle
          key={m.id}
          cx={m.x}
          cy={m.y}
          r={66}
          fill={cfg.cores[situacao.get(m.id)?.status ?? "disponivel"]}
        />
      ))}
    </svg>
  );
}
