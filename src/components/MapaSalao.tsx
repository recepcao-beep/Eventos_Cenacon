import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CoresMesa, DadosEvento, Elemento, Mesa, PaletaTema } from "@/lib/tipos";
import { CORES_STATUS, TEMAS, configSalao } from "@/lib/tipos";
import { salvarAgora, statusMesa } from "@/lib/store";
import { useImagem } from "@/lib/imagens";
import { cn } from "@/lib/utils";

const PaletaCtx = createContext<PaletaTema>(TEMAS.escuro);
const usePaleta = () => useContext(PaletaCtx);

export const SERIFA = "Georgia, 'Times New Roman', serif";


export const LARGURA = 5000;
export const ALTURA = 2600;

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 2.5;

interface Props {
  dados: DadosEvento;
  modo: "operacao" | "editor" | "tv";
  selecionadas?: string[];
  destacadas?: string[];
  elementoSelecionadoId?: string | null;
  grade?: number;
  snap?: boolean;
  gradeVisivel?: boolean;
  onClickMesa?: (mesa: Mesa) => void;
  onClickElemento?: (el: Elemento) => void;
  onMoverMesa?: (id: string, x: number, y: number) => void;
  onMoverElemento?: (id: string, x: number, y: number) => void;
  className?: string;
}

/** Passo modular do salão: uma mesa (com cadeiras) ocupa exatamente uma célula. */
export const PASSO = 200;

/**
 * Encaixa um valor na grade.
 * "intersecao" alinha nos cruzamentos das linhas; "centro", no meio da célula.
 */
export function encaixarNaGrade(
  valor: number,
  grade: number,
  ligado: boolean,
  modo: "centro" | "intersecao" = "intersecao",
) {
  if (!ligado || grade <= 0) return Math.round(valor);
  if (modo === "centro") return Math.round((Math.floor(valor / grade) + 0.5) * grade);
  return Math.round(valor / grade) * grade;
}

export function dimensoesMesa(mesa: Mesa) {
  const raio = mesa.raio ?? 58;
  const w = mesa.w ?? Math.max(110, Math.ceil(mesa.cadeiras / 2) * 40);
  const h = mesa.h ?? 70;
  return { raio, w, h };
}


export function MapaSalao({
  dados,
  modo,
  selecionadas = [],
  destacadas = [],
  elementoSelecionadoId,
  grade = PASSO / 2,
  snap = true,
  gradeVisivel = true,
  onClickMesa,
  onClickElemento,
  onMoverMesa,
  onMoverElemento,
  className,
}: Props) {
  const cfg = configSalao(dados.config);
  const pal = TEMAS[cfg.tema];
  const classico = cfg.tema === "classico";
  const largura = cfg.largura;
  const altura = cfg.altura;
  const mg = classico
    ? { s: 240, t: 560, b: 520 }
    : { s: 0, t: 0, b: 0 };
  const totalW = largura + mg.s * 2;
  const totalH = altura + mg.t + mg.b;
  const minX = -mg.s;
  const minY = -mg.t;
  const dimsRef = useRef({ largura: totalW, altura: totalH, minX, minY });
  dimsRef.current = { largura: totalW, altura: totalH, minX, minY };

  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.25);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const arrasto = useRef<
    | { tipo: "panorama"; x: number; y: number; ox: number; oy: number }
    | { tipo: "mesa" | "elemento"; id: string; dx: number; dy: number }
    | null
  >(null);
  const estadoRef = useRef({ zoom, offset });
  estadoRef.current = { zoom, offset };
  const quadro = useRef<number | null>(null);
  const ponteiro = useRef<{ x: number; y: number } | null>(null);
  const ultimaPos = useRef<{ x: number; y: number }>({ x: NaN, y: NaN });

  const ajustarTela = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const margem = modo === "tv" ? 1 : 0.96;
    const { largura: lw, altura: lh } = dimsRef.current;
    const escala = Math.min(rect.width / lw, rect.height / lh) * margem;
    setZoom(escala);
    setOffset({
      x: (rect.width - lw * escala) / 2,
      y: (rect.height - lh * escala) / 2,
    });
  }, [modo]);

  useLayoutEffect(() => {
    ajustarTela();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => ajustarTela());
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, totalW, totalH]);

  const paraMapa = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const { zoom: z, offset: o } = estadoRef.current;
    const d = dimsRef.current;
    return {
      x: (clientX - rect.left - o.x) / z + d.minX,
      y: (clientY - rect.top - o.y) / z + d.minY,
    };
  }, []);


  useEffect(() => {
    if (modo === "tv") return;
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const { zoom: z, offset: o } = estadoRef.current;
      const proximo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z * Math.exp(-dy * 0.0018)));
      const k = proximo / z;
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setOffset({ x: px - (px - o.x) * k, y: py - (py - o.y) * k });
      setZoom(proximo);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [modo]);

  function zoomNoCentro(fator: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    const { zoom: z, offset: o } = estadoRef.current;
    const proximo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z * fator));
    const k = proximo / z;
    const px = (rect?.width ?? 0) / 2;
    const py = (rect?.height ?? 0) / 2;
    setOffset({ x: px - (px - o.x) * k, y: py - (py - o.y) * k });
    setZoom(proximo);
  }

  const encaixar = (v: number) => encaixarNaGrade(v, grade, snap, cfg.snapModo);

  function onPointerDownFundo(e: React.PointerEvent) {
    if (modo === "tv") return;
    const alvo = e.target as HTMLElement;
    if (!alvo?.dataset || alvo.dataset["fundo"] !== "1") return;
    arrasto.current = {
      tipo: "panorama",
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  // Um único processamento por quadro (60 FPS) durante pan e arrasto.
  function onPointerMove(e: React.PointerEvent) {
    if (!arrasto.current) return;
    ponteiro.current = { x: e.clientX, y: e.clientY };
    if (quadro.current !== null) return;
    quadro.current = requestAnimationFrame(() => {
      quadro.current = null;
      const a = arrasto.current;
      const pt = ponteiro.current;
      if (!a || !pt) return;
      if (a.tipo === "panorama") {
        setOffset({ x: a.ox + (pt.x - a.x), y: a.oy + (pt.y - a.y) });
        return;
      }
      const p = paraMapa(pt.x, pt.y);
      const x = Math.min(largura - 20, Math.max(20, encaixar(p.x - a.dx)));
      const y = Math.min(altura - 20, Math.max(20, encaixar(p.y - a.dy)));
      if (x === ultimaPos.current.x && y === ultimaPos.current.y) return;
      ultimaPos.current = { x, y };
      if (a.tipo === "mesa") onMoverMesa?.(a.id, x, y);
      else onMoverElemento?.(a.id, x, y);
    });
  }

  function onPointerUp(e: React.PointerEvent) {
    arrasto.current = null;
    if (quadro.current !== null) {
      cancelAnimationFrame(quadro.current);
      quadro.current = null;
    }
    ultimaPos.current = { x: NaN, y: NaN };
    salvarAgora();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignora */
    }
  }

  const podeArrastar = modo === "editor";
  const mostrarGrade = modo === "editor" ? gradeVisivel : false;

  return (
    <PaletaCtx.Provider value={pal}>
    <div
      ref={containerRef}
      className={cn("relative w-full overflow-hidden rounded-xl border select-none", className)}
      style={{ touchAction: "none", backgroundColor: classico ? "#fbf7ec" : cfg.corFundo }}
      onPointerDown={onPointerDownFundo}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: totalW,
          height: totalH,
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
      >
        <svg
          viewBox={`${minX} ${minY} ${totalW} ${totalH}`}
          width={totalW}
          height={totalH}
          className="block"
        >

          <defs>
            <pattern
              id={`grade-${grade}`}
              width={grade}
              height={grade}
              patternUnits="userSpaceOnUse"
            >
              <rect width={grade} height={grade} fill={cfg.corFundo} />
              <path
                d={`M ${grade} 0 H 0 V ${grade}`}
                fill="none"
                stroke={cfg.corGrade}
                strokeWidth="1.5"
              />
            </pattern>
            <pattern
              id={`grade-forte-${grade}`}
              width={grade * 5}
              height={grade * 5}
              patternUnits="userSpaceOnUse"
            >
              <rect width={grade * 5} height={grade * 5} fill={`url(#grade-${grade})`} />
              <path
                d={`M ${grade * 5} 0 H 0 V ${grade * 5}`}
                fill="none"
                stroke={cfg.corGrade}
                strokeOpacity={0.9}
                strokeWidth="3"
              />
            </pattern>
          </defs>
          {classico ? (
            <rect
              data-fundo="1"
              x={minX}
              y={minY}
              width={totalW}
              height={totalH}
              fill="#fbf7ec"
            />
          ) : null}
          <rect
            data-fundo="1"
            width={largura}
            height={altura}
            fill={mostrarGrade ? `url(#grade-forte-${grade})` : cfg.corFundo}
          />
          <rect
            data-fundo="1"
            x={2}
            y={2}
            width={largura - 4}
            height={altura - 4}
            fill="none"
            stroke={classico ? pal.ouro : "#2a2f36"}
            strokeWidth={classico ? 10 : 4}
          />
          {classico ? (
            <Ornamentos
              largura={largura}
              altura={altura}
              mg={mg}
              pal={pal}
              titulo={dados.evento.salao || "SALÃO DE EVENTOS"}
            />
          ) : null}


          {dados.elementos.map((el) => (
            <g
              key={el.id}
              transform={`translate(${el.x} ${el.y}) rotate(${el.rot})`}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!podeArrastar || el.travado) return;
                const p = paraMapa(e.clientX, e.clientY);
                arrasto.current = { tipo: "elemento", id: el.id, dx: p.x - el.x, dy: p.y - el.y };
                (e.currentTarget.ownerSVGElement?.parentElement
                  ?.parentElement as HTMLElement)?.setPointerCapture?.(e.pointerId);
                onClickElemento?.(el);
              }}
              onClick={() => onClickElemento?.(el)}
              style={{ cursor: podeArrastar && !el.travado ? "move" : "default" }}
            >
              <GraficoElemento el={el} selecionado={elementoSelecionadoId === el.id} />
            </g>
          ))}

          {dados.mesas.map((mesa) => {
            const cor = cfg.cores[statusMesa(dados, mesa)];
            return (
              <g
                key={mesa.id}
                transform={`translate(${mesa.x} ${mesa.y}) rotate(${mesa.rot})`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!podeArrastar) return;
                  const p = paraMapa(e.clientX, e.clientY);
                  arrasto.current = { tipo: "mesa", id: mesa.id, dx: p.x - mesa.x, dy: p.y - mesa.y };
                  onClickMesa?.(mesa);
                }}
                onClick={(e) => {
                  if (modo === "tv") return;
                  e.stopPropagation();
                  if (!podeArrastar) onClickMesa?.(mesa);
                }}
                style={{ cursor: modo === "tv" ? "default" : "pointer" }}
              >
                <NoMesa
                  mesa={mesa}
                  cor={cor}
                  selecionada={selecionadas.includes(mesa.id)}
                  destacada={destacadas.includes(mesa.id)}
                  tv={modo === "tv"}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {modo !== "tv" ? (
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-background/90 p-1 shadow">
          <span className="px-2 text-xs tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <button
            className="h-8 w-8 rounded text-lg hover:bg-accent"
            onClick={() => zoomNoCentro(1.25)}
            aria-label="Aproximar"
          >
            +
          </button>
          <button
            className="h-8 w-8 rounded text-lg hover:bg-accent"
            onClick={() => zoomNoCentro(1 / 1.25)}
            aria-label="Afastar"
          >
            −
          </button>
          <button className="h-8 rounded px-2 text-xs hover:bg-accent" onClick={ajustarTela}>
            Ajustar à tela
          </button>
        </div>
      ) : null}
    </div>
    </PaletaCtx.Provider>
  );
}

/** Ramo de folhas decorativo (tema clássico). */
function Folhagem({ cor }: { cor: string }) {
  const folha = (a: number, d: number, s: number) => (
    <g key={`${a}-${d}`} transform={`rotate(${a}) translate(${d} 0) scale(${s})`}>
      <path d="M 0 0 C 40 -34 110 -30 140 0 C 110 30 40 34 0 0 Z" fill={cor} opacity={0.85} />
      <path d="M 6 0 H 132" stroke="#1d3a26" strokeWidth={3} opacity={0.5} />
    </g>
  );
  return (
    <g>
      <path d="M 0 0 C 120 -40 260 -60 420 -60" fill="none" stroke={cor} strokeWidth={7} />
      {[-42, -18, 6, 30, 54].map((a, i) => folha(a, 70 + i * 62, 0.85 - i * 0.07))}
      {[-64, -34, -6].map((a, i) => folha(a, 150 + i * 70, 0.6))}
    </g>
  );
}

/** Moldura, título, folhagens e legenda ilustrada do tema clássico. */
function Ornamentos({
  largura,
  altura,
  mg,
  pal,
  titulo,
}: {
  largura: number;
  altura: number;
  mg: { s: number; t: number; b: number };
  pal: PaletaTema;
  titulo: string;
}) {
  const verde = "#2f5d3a";
  const cantos: Array<[number, number, number, number]> = [
    [0, 0, 1, 1],
    [largura, 0, -1, 1],
    [0, altura, 1, -1],
    [largura, altura, -1, -1],
  ];
  const legenda: Array<{ t: string; i: React.ReactNode }> = [
    {
      t: "Mesa",
      i: (
        <g>
          <circle r={34} fill={pal.cores.disponivel} stroke={pal.ouro} strokeWidth={5} />
          {Array.from({ length: 8 }).map((_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return (
              <circle
                key={k}
                cx={Math.cos(a) * 46}
                cy={Math.sin(a) * 46}
                r={9}
                fill={pal.cores.disponivel}
              />
            );
          })}
        </g>
      ),
    },
    {
      t: "Sanitários",
      i: (
        <g transform="scale(1.5)">
          <g transform="translate(-14 0)" fill="#2563eb">
            <circle cx={0} cy={-22} r={7} />
            <path d="M -9 -13 h 18 l 2 20 -6 0 -1 20 -4 0 -1 -16 -1 16 -4 0 -1 -20 -6 0 Z" />
          </g>
          <g transform="translate(14 0)" fill="#ec4899">
            <circle cx={0} cy={-22} r={7} />
            <path d="M 0 -13 L 12 10 L -12 10 Z" />
            <path d="M -6 10 h 4 v 15 h -4 Z M 2 10 h 4 v 15 h -4 Z" />
          </g>
        </g>
      ),
    },
    {
      t: "Escada",
      i: (
        <g stroke={pal.traco} fill="none" strokeWidth={4}>
          <rect x={-34} y={-34} width={68} height={68} />
          {[-17, 0, 17].map((y) => (
            <line key={y} x1={-34} y1={y} x2={34} y2={y} strokeWidth={3} />
          ))}
        </g>
      ),
    },
    {
      t: "Buffet",
      i: (
        <g stroke={pal.traco} strokeWidth={4} fill="none">
          <path d="M -34 12 a 34 26 0 0 1 68 0 Z" fill={pal.ouro} stroke={pal.traco} />
          <line x1={-42} y1={12} x2={42} y2={12} strokeWidth={5} />
          <line x1={0} y1={-14} x2={0} y2={-24} strokeWidth={5} />
        </g>
      ),
    },
    {
      t: "Bar",
      i: (
        <g stroke={pal.ouro} strokeWidth={5} fill="none">
          <path d="M -26 -26 L 26 -26 L 0 4 Z" />
          <line x1={0} y1={4} x2={0} y2={26} />
          <line x1={-16} y1={26} x2={16} y2={26} />
        </g>
      ),
    },
    {
      t: "Palco",
      i: (
        <g fill={pal.ouro}>
          <rect x={-10} y={-32} width={20} height={34} rx={10} />
          <path
            d="M -18 -6 a 18 18 0 0 0 36 0"
            fill="none"
            stroke={pal.ouro}
            strokeWidth={5}
          />
          <line x1={0} y1={12} x2={0} y2={28} stroke={pal.ouro} strokeWidth={5} />
        </g>
      ),
    },
  ];

  const lw = Math.min(largura * 0.78, 3400);
  const ly = altura + mg.b * 0.42;
  const passo = lw / legenda.length;

  return (
    <g pointerEvents="none" fontFamily={SERIFA}>
      {/* título */}
      <g textAnchor="middle" fill={pal.tinta}>
        <text x={largura / 2} y={-mg.t + 150} fontSize={132} letterSpacing={26}>
          HOTEL VILLAGE INN
        </text>
        <text x={largura / 2} y={-mg.t + 300} fontSize={150} letterSpacing={20} fontWeight={700}>
          {titulo.toUpperCase()}
        </text>
        <text x={largura / 2} y={-mg.t + 400} fontSize={74} letterSpacing={34} fill={pal.ouro}>
          MAPA DE MESAS
        </text>
      </g>
      <text
        x={largura - 40}
        y={altura + mg.b - 110}
        textAnchor="end"
        fontSize={56}
        letterSpacing={16}
        fill={pal.ouro}
      >
        BOAS PESSOAS TORNAM GRANDES EVENTOS
      </text>

      <text
        x={40}
        y={altura + mg.b - 110}
        fontSize={56}
        letterSpacing={16}
        fill={pal.ouro}
      >
        ENCONTROS QUE INSPIRAM
      </text>

      {/* cantos em ângulo dourado */}
      {cantos.map(([cx, cy, sx, sy], i) => (
        <g key={i} transform={`translate(${cx} ${cy}) scale(${sx} ${sy})`}>
          <rect x={-26} y={-26} width={120} height={52} fill="#2f3337" rx={8} />
          <rect x={-26} y={-26} width={52} height={120} fill="#2f3337" rx={8} />
        </g>
      ))}

      {/* folhagens nos cantos da página */}
      <g transform={`translate(${minXCanto(mg)} ${-mg.t + 60}) rotate(20)`}>
        <Folhagem cor={verde} />
      </g>
      <g
        transform={`translate(${largura + mg.s - 60} ${altura + mg.b - 80}) rotate(200)`}
      >
        <Folhagem cor={verde} />
      </g>

      {/* legenda ilustrada */}
      <g transform={`translate(${(largura - lw) / 2} ${ly})`}>
        <rect
          x={0}
          y={-110}
          width={lw}
          height={260}
          rx={26}
          fill="#f6f0e2"
          stroke={pal.ouro}
          strokeWidth={4}
        />
        {legenda.map((l, i) => (
          <g key={l.t} transform={`translate(${passo * (i + 0.5)} 0)`}>
            {i > 0 ? (
              <line
                x1={-passo / 2}
                y1={-70}
                x2={-passo / 2}
                y2={110}
                stroke={pal.ouro}
                strokeOpacity={0.5}
                strokeWidth={3}
              />
            ) : null}
            <g transform="translate(0 -10)">{l.i}</g>
            <text textAnchor="middle" y={108} fontSize={52} fill={pal.tinta}>
              {l.t}
            </text>
          </g>
        ))}
      </g>
    </g>
  );
}

function minXCanto(mg: { s: number }) {
  return -mg.s + 60;
}



/** Cadeiras distribuídas ao redor de uma mesa redonda. */
function CadeirasRedondas({ raio, cadeiras, cor }: { raio: number; cadeiras: number; cor: string }) {
  const n = Math.max(0, Math.round(cadeiras));
  const dist = raio * 1.36;
  const rc = Math.max(6, raio * 0.3);
  return (
    <g fill={cor} opacity={0.9}>
      {Array.from({ length: n }).map((_, i) => {
        const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle key={i} cx={Math.cos(ang) * dist} cy={Math.sin(ang) * dist} r={rc} />
        );
      })}
    </g>
  );
}

/** Cadeiras distribuídas nos lados maiores de uma mesa retangular. */
function CadeirasRetangulares({
  w,
  h,
  cadeiras,
  cor,
}: {
  w: number;
  h: number;
  cadeiras: number;
  cor: string;
}) {
  const n = Math.max(0, Math.round(cadeiras));
  const cima = Math.ceil(n / 2);
  const baixo = n - cima;
  const rc = Math.max(6, Math.min(w, h) * 0.2);
  const linha = (qtd: number, y: number) =>
    Array.from({ length: qtd }).map((_, i) => (
      <circle key={`${y}-${i}`} cx={-w / 2 + (w / (qtd + 1)) * (i + 1)} cy={y} r={rc} />
    ));
  return (
    <g fill={cor} opacity={0.9}>
      {linha(cima, -h / 2 - rc * 1.15)}
      {linha(baixo, h / 2 + rc * 1.15)}
    </g>
  );
}

const NoMesa = memo(function NoMesa({
  mesa,
  cor,
  selecionada,
  destacada,
  tv,
}: {
  mesa: Mesa;
  cor: string;
  selecionada: boolean;
  destacada: boolean;
  tv: boolean;
}) {
  const pal = usePaleta();
  const classico = pal === TEMAS.classico;
  const dim = dimensoesMesa(mesa);
  const traco = selecionada
    ? "#fbbf24"
    : destacada
      ? classico
        ? "#111827"
        : "#f8fafc"
      : classico
        ? pal.ouro
        : "transparent";
  const larguraTraco = selecionada || destacada ? 5 : classico ? Math.max(3, dim.raio * 0.08) : 0;
  const fonte = mesa.forma === "redonda" ? dim.raio * 0.8 : Math.min(dim.w, dim.h) * 0.6;
  const corCadeira = classico ? pal.ouro : cor;
  return (
    <>
      {mesa.forma === "redonda" ? (
        <>
          <CadeirasRedondas raio={dim.raio} cadeiras={mesa.cadeiras} cor={corCadeira} />
          <circle r={dim.raio} fill={cor} stroke={traco} strokeWidth={larguraTraco} />
          <circle
            r={dim.raio * 0.84}
            fill="none"
            stroke={classico ? pal.ouro : "#ffffff"}
            strokeOpacity={classico ? 0.5 : 0.28}
            strokeWidth={Math.max(1.5, dim.raio * 0.05)}
          />
        </>
      ) : (
        <>
          <CadeirasRetangulares w={dim.w} h={dim.h} cadeiras={mesa.cadeiras} cor={corCadeira} />
          <rect
            x={-dim.w / 2}
            y={-dim.h / 2}
            width={dim.w}
            height={dim.h}
            rx={12}
            fill={cor}
            stroke={traco}
            strokeWidth={larguraTraco}
          />
        </>
      )}
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill={pal.numeroMesa}
        fontSize={Math.round(fonte * (tv ? 1.05 : 1))}
        fontWeight={800}
        letterSpacing={1}
        transform={`rotate(${-mesa.rot})`}
      >
        {String(mesa.numero).padStart(2, "0")}
      </text>
    </>
  );

});


/** Silhueta de pessoa (equipe de serviço) desenhada em linha branca. */
function Pessoa({ x, s, braco }: { x: number; s: number; braco?: boolean }) {
  const TRACO = usePaleta().traco;
  return (
    <g transform={`translate(${x} 0) scale(${s})`} fill={TRACO} stroke="none">
      <circle cx={0} cy={-30} r={7.5} />
      <path d="M -8 -20 q 8 -4 16 0 l 3 22 -6 1 -1 24 -4 0 -1 -18 -1 18 -4 0 -1 -25 -5 -1 Z" />
      {braco ? <path d="M 6 -18 l 16 -10 3 5 -17 11 Z" /> : null}
    </g>
  );
}

/** Rechaud / prato térmico do buffet. */
function Rechaud({ x, s }: { x: number; s: number }) {
  const TRACO = usePaleta().traco;
  return (
    <g transform={`translate(${x} 0) scale(${s})`} fill="none" stroke={TRACO} strokeWidth={2.4}>
      <path d="M -14 0 a 14 10 0 0 1 28 0 Z" fill={TRACO} />
      <line x1={-18} y1={0} x2={18} y2={0} strokeWidth={3} />
      <line x1={0} y1={-10} x2={0} y2={-15} strokeWidth={3} />
    </g>
  );
}

/** Palco: tablado em losangos, treliças (truss), refletores e caixas acústicas. */
function Palco({ id, x, y, w, h }: { id: string; x: number; y: number; w: number; h: number }) {
  const TRACO = usePaleta().traco;
  const px0 = x + w * 0.16;
  const px1 = x + w * 0.84;
  const py0 = y + h * 0.16;
  const py1 = y + h * 0.84;
  const lw = px1 - px0;
  const lh = py1 - py0;
  const passo = Math.max(24, Math.min(lw, lh) / 4);
  const barra = Math.min(w, h) * 0.09;
  const clipe = `palco-${id}`;

  const trelicaH = (yy: number) => {
    const n = Math.max(4, Math.round(lw / (barra * 1.6)));
    const p = lw / n;
    return (
      <g stroke={TRACO} strokeWidth={2.2} fill="none">
        <line x1={px0} y1={yy} x2={px1} y2={yy} strokeWidth={3} />
        <line x1={px0} y1={yy + barra} x2={px1} y2={yy + barra} strokeWidth={3} />
        {Array.from({ length: n }).map((_, i) => (
          <g key={i}>
            <line x1={px0 + p * i} y1={yy} x2={px0 + p * (i + 1)} y2={yy + barra} />
            <line x1={px0 + p * i} y1={yy + barra} x2={px0 + p * (i + 1)} y2={yy} />
          </g>
        ))}
      </g>
    );
  };

  const trelicaV = (xx: number) => {
    const n = Math.max(4, Math.round(lh / (barra * 1.6)));
    const p = lh / n;
    return (
      <g stroke={TRACO} strokeWidth={2.2} fill="none">
        <line x1={xx} y1={py0} x2={xx} y2={py1} strokeWidth={3} />
        <line x1={xx + barra} y1={py0} x2={xx + barra} y2={py1} strokeWidth={3} />
        {Array.from({ length: n }).map((_, i) => (
          <g key={i}>
            <line x1={xx} y1={py0 + p * i} x2={xx + barra} y2={py0 + p * (i + 1)} />
            <line x1={xx + barra} y1={py0 + p * i} x2={xx} y2={py0 + p * (i + 1)} />
          </g>
        ))}
      </g>
    );
  };

  return (
    <g>
      <defs>
        <clipPath id={clipe}>
          <rect x={px0} y={py0} width={lw} height={lh} />
        </clipPath>
      </defs>

      {/* tablado com padrão em losangos */}
      <g clipPath={`url(#${clipe})`} stroke={TRACO} strokeOpacity={0.55} strokeWidth={1.6}>
        {Array.from({ length: Math.ceil((lw + lh) / passo) }).map((_, i) => (
          <line
            key={`a${i}`}
            x1={px0 + i * passo}
            y1={py0}
            x2={px0 + i * passo - lh}
            y2={py1}
          />
        ))}
        {Array.from({ length: Math.ceil((lw + lh) / passo) }).map((_, i) => (
          <line
            key={`b${i}`}
            x1={px0 - lh + i * passo}
            y1={py0}
            x2={px0 + i * passo}
            y2={py1}
          />
        ))}
      </g>
      <rect
        x={px0}
        y={py0}
        width={lw}
        height={lh}
        fill="none"
        stroke={TRACO}
        strokeWidth={2.5}
      />

      {/* treliças: travessas superior/inferior e postes laterais */}
      {trelicaH(py0 - barra * 1.5)}
      {trelicaH(py1 + barra * 0.5)}
      {trelicaV(px0 - barra * 1.6)}
      {trelicaV(px1 + barra * 0.6)}

      {/* refletores suspensos voltados para baixo */}
      {[0.2, 0.4, 0.6, 0.8].map((p, i) => {
        const cx = px0 + lw * p;
        const cy = py0 - barra * 0.4;
        const r = barra * 0.55;
        return (
          <g key={i} stroke={TRACO} strokeWidth={2} fill={TRACO}>
            <line x1={cx} y1={py0 - barra * 1.5} x2={cx} y2={cy - r} />
            <path
              d={`M ${cx - r * 0.7} ${cy - r} L ${cx + r * 0.7} ${cy - r} L ${cx + r * 1.2} ${
                cy + r
              } L ${cx - r * 1.2} ${cy + r} Z`}
            />
          </g>
        );
      })}

      {/* caixas acústicas com cones duplos */}
      {[py0 - barra * 2.6, py1 + barra * 1.8].map((cy, i) => {
        const cw = Math.min(w, h) * 0.26;
        const ch = Math.min(w, h) * 0.17;
        const cx = px1 + barra * 1.9 - cw * 0.35;
        return (
          <g key={i} stroke={TRACO} strokeWidth={2.4} fill="none">
            <rect x={cx} y={cy - ch / 2} width={cw} height={ch} rx={3} />
            <circle cx={cx + cw * 0.32} cy={cy} r={ch * 0.28} />
            <circle cx={cx + cw * 0.32} cy={cy} r={ch * 0.1} fill={TRACO} />
            <circle cx={cx + cw * 0.72} cy={cy} r={ch * 0.28} />
            <circle cx={cx + cw * 0.72} cy={cy} r={ch * 0.1} fill={TRACO} />
          </g>
        );
      })}
    </g>
  );
}

function GraficoElemento({ el, selecionado }: { el: Elemento; selecionado: boolean }) {
  const pal = usePaleta();
  const TRACO = pal.traco;
  const fonteImagem = useImagem(el.tipo === "imagem" ? el.imagemId : null);
  const w = el.w;
  const h = el.h;
  const x = -w / 2;
  const y = -h / 2;
  const s = Math.min(w, h) / 90;
  const rotulo = el.tipo === "texto" ? el.texto : "";

  const contorno = selecionado ? (
    <rect
      x={x - 6}
      y={y - 6}
      width={w + 12}
      height={h + 12}
      rx={10}
      fill="none"
      stroke="#fbbf24"
      strokeWidth={4}
    />
  ) : null;

  if (el.tipo === "imagem") {
    return (
      <g>
        {fonteImagem ? (
          <image
            href={fonteImagem}
            x={x}
            y={y}
            width={w}
            height={h}
            opacity={el.opacidade ?? 1}
            preserveAspectRatio="none"
          />
        ) : (
          <g>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill="#111827"
              stroke="#334155"
              strokeDasharray="10 8"
              strokeWidth={3}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill="#64748b"
              fontSize={Math.max(14, Math.min(w, h) * 0.12)}
            >
              Imagem
            </text>
          </g>
        )}
        {contorno}
      </g>
    );
  }

  if (el.tipo === "divisoria") {
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill={TRACO} />
        {contorno}
      </g>
    );
  }

  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="transparent" />

      {el.tipo === "buffet" ? (
        <g>
          {Array.from({ length: Math.max(2, Math.round(w / 130)) }).map((_, i, arr) => {
            const passo = w / arr.length;
            const px = x + passo * (i + 0.5);
            return (
              <g key={i} transform={`translate(${px} 0)`}>
                <Pessoa x={-passo * 0.26} s={s * 1.1} braco={i % 3 === 1} />
                <g transform={`translate(${passo * 0.24} ${h * 0.2})`}>
                  <Rechaud x={0} s={s * 1.6} />
                </g>
              </g>
            );
          })}
          <line
            x1={x}
            y1={y + h * 0.86}
            x2={x + w}
            y2={y + h * 0.86}
            stroke={TRACO}
            strokeWidth={5}
          />
        </g>
      ) : null}

      {el.tipo === "bar" ? (
        <g stroke={TRACO} fill="none" strokeWidth={3}>
          {/* garrafas e copos sobre o balcão */}
          {[0.14, 0.3, 0.46, 0.62, 0.78].map((p, i) => (
            <g key={i} transform={`translate(${x + w * p} ${y + h * 0.2}) scale(${s})`}>
              {i % 2 === 0 ? (
                <path d="M -4 6 L -4 -8 L -2 -14 L 2 -14 L 4 -8 L 4 6 Z" />
              ) : (
                <path d="M -6 -10 L 6 -10 L 2 0 L 2 6 L -2 6 L -2 0 Z" />
              )}
            </g>
          ))}
          {/* balcão */}
          <rect x={x + w * 0.04} y={y + h * 0.38} width={w * 0.92} height={h * 0.18} />
          <line x1={x + w * 0.04} y1={y + h * 0.62} x2={x + w * 0.96} y2={y + h * 0.62} />
          {/* banquetas */}
          {[0.2, 0.42, 0.64, 0.86].map((p, i) => (
            <g key={i} transform={`translate(${x + w * p} ${y + h * 0.8}) scale(${s})`}>
              <circle cx={0} cy={-6} r={7} />
              <line x1={0} y1={1} x2={0} y2={12} />
              <line x1={-7} y1={12} x2={7} y2={12} />
            </g>
          ))}
        </g>
      ) : null}

      {el.tipo === "escada" ? (
        <g stroke={TRACO} fill="none" strokeWidth={3}>
          <rect x={x} y={y} width={w} height={h} />
          {Array.from({ length: Math.max(4, Math.round(h / 26)) }).map((_, i, arr) => {
            const passo = h / (arr.length + 1);
            const yy = y + passo * (i + 1);
            return <line key={i} x1={x} y1={yy} x2={x + w} y2={yy} strokeWidth={2.5} />;
          })}
        </g>
      ) : null}

      {el.tipo === "banheiro" ? (
        <g>
          {/* masculino (azul) */}
          <g transform={`translate(${-w * 0.2} ${h * 0.06}) scale(${s * 1.3})`} fill="#2563eb">
            <circle cx={0} cy={-26} r={7.5} />
            <path d="M -9 -16 h 18 l 2 20 -6 0 -1 22 -4 0 -1 -18 -1 18 -4 0 -1 -22 -6 0 Z" />
          </g>
          {/* feminino (rosa) */}
          <g transform={`translate(${w * 0.2} ${h * 0.06}) scale(${s * 1.3})`} fill="#ec4899">
            <circle cx={0} cy={-26} r={7.5} />
            <path d="M 0 -17 L 13 8 L -13 8 Z" />
            <path d="M -6 8 h 4 v 18 h -4 Z M 2 8 h 4 v 18 h -4 Z" />
          </g>
          {/* seta indicativa */}
          <g stroke={TRACO} strokeWidth={3} fill="none">
            <line x1={x + w * 0.02} y1={y + h * 0.12} x2={x + w * 0.6} y2={y + h * 0.12} />
            <path
              d={`M ${x + w * 0.12} ${y + h * 0.02} L ${x + w * 0.02} ${y + h * 0.12} L ${
                x + w * 0.12
              } ${y + h * 0.22}`}
            />
          </g>
        </g>
      ) : null}

      {el.tipo === "palco" ? <Palco id={el.id} x={x} y={y} w={w} h={h} /> : null}

      {el.tipo === "entrada" || el.tipo === "saida" ? (
        <g stroke={TRACO} fill="none" strokeWidth={3}>
          <rect x={x + w * 0.06} y={y + h * 0.16} width={w * 0.32} height={h * 0.68} rx={3} />
          <circle cx={x + w * 0.33} cy={0} r={3.5} fill={TRACO} />
          <g transform={`translate(${x + w * 0.7} 0) ${el.tipo === "saida" ? "" : "scale(-1 1)"}`}>
            <line x1={-w * 0.16} y1={0} x2={w * 0.14} y2={0} strokeWidth={4} />
            <path
              d={`M ${w * 0.05} ${-h * 0.18} L ${w * 0.14} 0 L ${w * 0.05} ${h * 0.18}`}
              strokeWidth={4}
            />
          </g>
        </g>
      ) : null}

      {rotulo ? (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fill={pal.tinta}
          fontSize={26}
          fontWeight={700}
        >
          {rotulo}
        </text>
      ) : null}

      {contorno}
    </g>
  );
}

export function Legenda({ className, cores }: { className?: string; cores?: CoresMesa }) {
  const p = cores ?? CORES_STATUS;
  const itens = [
    { cor: p.disponivel, texto: "Disponível" },
    { cor: p.reservada, texto: "Reservada" },
    { cor: p.indisponivel, texto: "Indisponível" },
    { cor: p.atencao, texto: "Atenção" },
  ];
  return (
    <div className={cn("flex flex-wrap items-center gap-4", className)}>
      {itens.map((i) => (
        <span key={i.texto} className="flex items-center gap-2 text-sm">
          <span className="h-4 w-4 rounded-full" style={{ backgroundColor: i.cor }} />
          {i.texto}
        </span>
      ))}
    </div>
  );
}
