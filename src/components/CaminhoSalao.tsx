import type { PontoRota } from "@/lib/tipos";

export function CaminhoSalao({
  pontos,
  entrada,
  destino,
}: {
  pontos: PontoRota[];
  entrada: { x: number; y: number };
  destino?: { x: number; y: number; numero: number } | undefined;
}) {
  return (
    <g data-caminho="1" pointerEvents="none">
      {pontos.slice(1).map((p, i) => {
        const a = pontos[i]!;
        const escada = a.andar !== p.andar;
        const d = `M ${a.x} ${a.y} L ${p.x} ${p.y}`;
        return (
          <g key={i}>
            <path d={d} fill="none" stroke="#0f172a" strokeWidth={18} strokeLinecap="round" />
            <path
              data-trecho={escada ? "escada" : p.andar === 1 ? "mezanino" : "terreo"}
              d={d}
              fill="none"
              stroke={escada ? "#fff" : p.andar === 1 ? "#fb923c" : "#38bdf8"}
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={escada ? "12 10" : undefined}
            />
          </g>
        );
      })}
      <circle cx={entrada.x} cy={entrada.y} r={26} fill="#38bdf8" stroke="#fff" strokeWidth={5} />
      <text
        x={entrada.x}
        y={entrada.y - 46}
        textAnchor="middle"
        fontFamily="Arial"
        fontSize={36}
        fontWeight={700}
        fill="#fff"
        stroke="#0f172a"
        strokeWidth={9}
        paintOrder="stroke"
      >
        ENTRADA · TÉRREO
      </text>
      {destino ? (
        <g>
          <circle
            cx={destino.x}
            cy={destino.y}
            r={115}
            fill="none"
            stroke="#0f172a"
            strokeWidth={16}
          />
          <circle
            cx={destino.x}
            cy={destino.y}
            r={115}
            fill="none"
            stroke="#fff"
            strokeWidth={7}
            strokeDasharray="16 10"
          />
          <text
            x={destino.x}
            y={destino.y - 145}
            textAnchor="middle"
            fontFamily="Arial"
            fontSize={42}
            fontWeight={700}
            fill="#fff"
            stroke="#0f172a"
            strokeWidth={10}
            paintOrder="stroke"
          >
            MESA {destino.numero}
          </text>
        </g>
      ) : null}
    </g>
  );
}
