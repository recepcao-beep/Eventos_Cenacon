import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Minus, Plus } from "lucide-react";
import type { CoresMesa, DadosEvento, Elemento, Mesa, PaletaTema } from "@/lib/tipos";
import { CORES_STATUS, TEMAS, configSalao } from "@/lib/tipos";
import { salvarAgora, situacaoDasMesas } from "@/lib/store";
import { useImagem } from "@/lib/imagens";
import { COR_EM_RESERVA } from "@/lib/emReserva";
import { cn } from "@/lib/utils";

const PaletaCtx = createContext<PaletaTema>(TEMAS.escuro);
const usePaleta = () => useContext(PaletaCtx);

export const SERIFA = "Georgia, 'Times New Roman', serif";

export const LARGURA = 5000;
export const ALTURA = 2600;

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 2.5;

type ItemArrasto = { tipo: "mesa" | "elemento"; id: string; x: number; y: number };

interface Props {
  sobreposicao?: React.ReactNode;
  onMarcarPonto?: ((p: { x: number; y: number }) => void) | undefined;
  dados: DadosEvento;
  modo: "operacao" | "editor" | "tv";
  selecionadas?: string[];
  destacadas?: string[];
  elementosSelecionados?: string[];
  ferramenta?: "selecionar" | "mover";
  onSelecaoEditor?: (mesas: string[], elementos: string[]) => void;
  onMoverGrupo?: (itens: ItemArrasto[], primeira: boolean) => void;
  grade?: number;
  snap?: boolean;
  gradeVisivel?: boolean;
  onClickMesa?: (mesa: Mesa) => void;
  /** Região a enquadrar; ao mudar, o mapa vai até ela. */
  foco?: { x: number; y: number; w: number; h: number } | null;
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

/** Abaixo deste diâmetro na tela, um toque aproxima o mapa em vez de escolher a mesa errada. */
const TOQUE_MINIMO = 16;
const limitarZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
const SEM_ITENS: string[] = [];

type Arrasto =
  | { tipo: "panorama"; x: number; y: number; ox: number; oy: number; mudou: boolean }
  | {
      tipo: "grupo";
      itens: ItemArrasto[];
      x: number;
      y: number;
      clientX: number;
      clientY: number;
      ax: number;
      ay: number;
      mudou: boolean;
    }
  | { tipo: "selecao"; x: number; y: number; mesas: string[]; elementos: string[] }
  | { tipo: "pinca"; dist: number; zoom: number; mx: number; my: number };

export function MapaSalao({
  sobreposicao,
  onMarcarPonto,
  dados,
  modo,
  selecionadas = SEM_ITENS,
  destacadas = SEM_ITENS,
  elementosSelecionados = SEM_ITENS,
  ferramenta = "selecionar",
  onSelecaoEditor,
  onMoverGrupo,
  grade = PASSO / 2,
  snap = true,
  gradeVisivel = true,
  onClickMesa,
  foco = null,
  className,
}: Props) {
  const cfg = configSalao(dados.config);
  const pal = TEMAS[cfg.tema];
  const classico = cfg.tema === "classico";
  const largura = cfg.largura;
  const altura = cfg.altura;
  const mg = classico ? { s: 240, t: 560, b: 520 } : { s: 0, t: 0, b: 0 };
  const totalW = largura + mg.s * 2;
  const totalH = altura + mg.t + mg.b;
  const minX = -mg.s;
  const minY = -mg.t;
  const dimsRef = useRef({ largura: totalW, altura: totalH, minX, minY });
  dimsRef.current = { largura: totalW, altura: totalH, minX, minY };

  const containerRef = useRef<HTMLDivElement>(null);
  const camadaRef = useRef<HTMLDivElement>(null);
  const rotuloZoom = useRef<HTMLSpanElement>(null);
  /*
   * Zoom e posição ficam fora do estado do React: aproximar e arrastar só mudam
   * o transform da camada, sem redesenhar mesas e elementos a cada quadro.
   */
  const vista = useRef({ zoom: 0.25, x: 0, y: 0 });
  const mexeu = useRef(false);
  const arrasto = useRef<Arrasto | null>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const tipoPonteiro = useRef("mouse");
  const arrastou = useRef(false);
  const quadro = useRef<number | null>(null);
  const descanso = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ultimaPos = useRef<{ x: number; y: number }>({ x: NaN, y: NaN });
  const [caixa, setCaixa] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const brilho = "brilho-" + useId().replace(/[^a-zA-Z0-9]/g, "");

  const definirVista = useCallback((zoom: number, x: number, y: number, suave = false) => {
    vista.current = { zoom, x, y };
    const camada = camadaRef.current;
    if (!camada) return;
    camada.style.transition = suave ? "transform .28s ease-out" : "none";
    camada.style.willChange = "transform";
    camada.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    if (rotuloZoom.current) rotuloZoom.current.textContent = `${Math.round(zoom * 100)}%`;
    // Ao parar, o navegador volta a desenhar o mapa com nitidez total.
    clearTimeout(descanso.current);
    descanso.current = setTimeout(() => {
      camada.style.willChange = "auto";
      camada.style.transition = "none";
    }, 340);
  }, []);
  useEffect(() => () => clearTimeout(descanso.current), []);

  /** Mostra uma região do mapa, centralizada. */
  const enquadrar = useCallback(
    (r: { x: number; y: number; w: number; h: number }, margem: number, suave: boolean) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const d = dimsRef.current;
      const z = Math.min(rect.width / r.w, rect.height / r.h) * margem;
      const cx = r.x + r.w / 2 - d.minX;
      const cy = r.y + r.h / 2 - d.minY;
      definirVista(z, rect.width / 2 - cx * z, rect.height / 2 - cy * z, suave);
    },
    [definirVista],
  );

  const ajustarTela = useCallback(
    (suave = false) => {
      const d = dimsRef.current;
      enquadrar(
        { x: d.minX, y: d.minY, w: d.largura, h: d.altura },
        modo === "tv" ? 1 : 0.97,
        suave,
      );
    },
    [enquadrar, modo],
  );

  const chaveFoco = foco ? [foco.x, foco.y, foco.w, foco.h].map(Math.round).join() : "";
  const focoRef = useRef(foco);
  focoRef.current = foco;

  const vistaInicial = useCallback(
    (suave = false) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      if (focoRef.current) {
        enquadrar(focoRef.current, 0.9, suave);
        return;
      }
      const d = dimsRef.current;
      // Celular em pé: o salão inteiro ficaria pequeno demais para tocar nas mesas.
      const alto = rect.height / d.altura;
      if (modo === "operacao" && rect.width < 640 && alto > rect.width / d.largura) {
        definirVista(alto, (rect.width - d.largura * alto) / 2, 0, suave);
        return;
      }
      ajustarTela(suave);
    },
    [ajustarTela, definirVista, enquadrar, modo],
  );

  useLayoutEffect(() => {
    mexeu.current = false;
    vistaInicial();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let anterior = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const atual = { w: el.clientWidth, h: el.clientHeight };
      if (atual.w === anterior.w && atual.h === anterior.h) return;
      if (mexeu.current) {
        // Mantém no centro o que a pessoa estava vendo.
        const v = vista.current;
        definirVista(v.zoom, v.x + (atual.w - anterior.w) / 2, v.y + (atual.h - anterior.h) / 2);
      } else vistaInicial();
      anterior = atual;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [vistaInicial, definirVista, totalW, totalH]);

  const primeiroFoco = useRef(true);
  useEffect(() => {
    if (primeiroFoco.current) {
      primeiroFoco.current = false;
      return;
    }
    mexeu.current = false;
    vistaInicial(true);
  }, [chaveFoco, vistaInicial]);

  const paraMapa = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const v = vista.current;
    const d = dimsRef.current;
    return {
      x: (clientX - rect.left - v.x) / v.zoom + d.minX,
      y: (clientY - rect.top - v.y) / v.zoom + d.minY,
    };
  }, []);

  /** Aproxima mantendo parado o ponto (px, py) da tela. */
  const zoomEm = useCallback(
    (proximo: number, px: number, py: number, suave = false) => {
      const v = vista.current;
      const z = limitarZoom(proximo);
      const k = z / v.zoom;
      mexeu.current = true;
      definirVista(z, px - (px - v.x) * k, py - (py - v.y) * k, suave);
    },
    [definirVista],
  );

  useEffect(() => {
    if (modo === "tv") return;
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomEm(
        vista.current.zoom * Math.exp(-dy * 0.0018),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [modo, zoomEm]);

  function zoomNoCentro(fator: number) {
    const el = containerRef.current;
    if (el) zoomEm(vista.current.zoom * fator, el.clientWidth / 2, el.clientHeight / 2, true);
  }

  const encaixar = (v: number) => encaixarNaGrade(v, grade, snap, cfg.snapModo);

  function capturar(pointerId: number) {
    try {
      containerRef.current?.setPointerCapture(pointerId);
    } catch {
      /* O ponteiro já foi solto. */
    }
  }

  function iniciarItem(e: React.PointerEvent, item: Mesa | Elemento, tipo: "mesa" | "elemento") {
    e.preventDefault();
    containerRef.current?.focus({ preventScroll: true });
    const aditivo = e.shiftKey || e.ctrlKey || e.metaKey;
    const lista = tipo === "mesa" ? selecionadas : elementosSelecionados;
    const escolhido = lista.includes(item.id);
    let mesas = selecionadas;
    let elementos = elementosSelecionados;
    if (aditivo) {
      const nova = escolhido ? lista.filter((id) => id !== item.id) : [...lista, item.id];
      if (tipo === "mesa") mesas = nova;
      else elementos = nova;
    } else if (!escolhido) {
      mesas = tipo === "mesa" ? [item.id] : [];
      elementos = tipo === "elemento" ? [item.id] : [];
    }
    onSelecaoEditor?.(mesas, elementos);
    if (aditivo || (tipo === "elemento" && (item as Elemento).travado)) return;
    const itens: ItemArrasto[] = [
      ...dados.mesas
        .filter((m) => mesas.includes(m.id))
        .map((m) => ({ tipo: "mesa" as const, id: m.id, x: m.x, y: m.y })),
      ...dados.elementos
        .filter((el) => elementos.includes(el.id) && !el.travado)
        .map((el) => ({ tipo: "elemento" as const, id: el.id, x: el.x, y: el.y })),
    ];
    if (!itens.length) return;
    const p = paraMapa(e.clientX, e.clientY);
    arrasto.current = {
      tipo: "grupo",
      itens,
      x: p.x,
      y: p.y,
      clientX: e.clientX,
      clientY: e.clientY,
      ax: item.x,
      ay: item.y,
      mudou: false,
    };
    capturar(e.pointerId);
  }

  function iniciarPinca() {
    const [a, b] = [...dedos.current.values()];
    const rect = containerRef.current?.getBoundingClientRect();
    if (!a || !b || !rect) return;
    const v = vista.current;
    const cx = (a.x + b.x) / 2 - rect.left;
    const cy = (a.y + b.y) / 2 - rect.top;
    arrastou.current = true;
    mexeu.current = true;
    setCaixa(null);
    arrasto.current = {
      tipo: "pinca",
      dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
      zoom: v.zoom,
      mx: (cx - v.x) / v.zoom,
      my: (cy - v.y) / v.zoom,
    };
    for (const id of dedos.current.keys()) capturar(id);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (modo === "tv" || (e.button !== 0 && e.button !== 1)) return;
    const alvo = e.target as Element;
    if (alvo.closest("[data-controles]")) return;
    tipoPonteiro.current = e.pointerType;
    if (e.isPrimary) {
      dedos.current.clear();
      arrastou.current = false;
    }
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.current.size === 2) {
      iniciarPinca();
      return;
    }
    if (dedos.current.size > 2) return;
    ultimaPos.current = { x: NaN, y: NaN };
    if (modo === "editor" && ferramenta === "selecionar" && !e.altKey && e.button === 0) {
      const mesaId = alvo.closest("[data-mesa-id]")?.getAttribute("data-mesa-id");
      const elId = alvo.closest("[data-elemento-id]")?.getAttribute("data-elemento-id");
      const mesa = mesaId && dados.mesas.find((m) => m.id === mesaId);
      const elemento = elId && dados.elementos.find((x) => x.id === elId);
      if (mesa) return iniciarItem(e, mesa, "mesa");
      if (elemento) return iniciarItem(e, elemento, "elemento");
      e.preventDefault();
      containerRef.current?.focus({ preventScroll: true });
      const p = paraMapa(e.clientX, e.clientY);
      const aditivo = e.shiftKey || e.ctrlKey || e.metaKey;
      const mesas = aditivo ? selecionadas : [];
      const elementos = aditivo ? elementosSelecionados : [];
      arrasto.current = { tipo: "selecao", x: p.x, y: p.y, mesas, elementos };
      onSelecaoEditor?.(mesas, elementos);
      setCaixa({ x: p.x, y: p.y, w: 0, h: 0 });
      capturar(e.pointerId);
      return;
    }
    if (e.button === 1) e.preventDefault();
    const v = vista.current;
    // A captura só acontece quando o dedo anda; assim um toque parado ainda escolhe a mesa.
    arrasto.current = {
      tipo: "panorama",
      x: e.clientX,
      y: e.clientY,
      ox: v.x,
      oy: v.y,
      mudou: false,
    };
  }

  function processar(clientX: number, clientY: number, pointerId: number) {
    const a = arrasto.current;
    if (!a) return;
    if (a.tipo === "pinca") {
      const [p, q] = [...dedos.current.values()];
      const rect = containerRef.current?.getBoundingClientRect();
      if (!p || !q || !rect) return;
      const z = limitarZoom((a.zoom * Math.hypot(p.x - q.x, p.y - q.y)) / a.dist);
      definirVista(
        z,
        (p.x + q.x) / 2 - rect.left - a.mx * z,
        (p.y + q.y) / 2 - rect.top - a.my * z,
      );
      return;
    }
    if (a.tipo === "panorama") {
      const dx = clientX - a.x;
      const dy = clientY - a.y;
      if (!a.mudou) {
        if (Math.hypot(dx, dy) < (tipoPonteiro.current === "touch" ? 8 : 4)) return;
        a.mudou = true;
        arrastou.current = true;
        mexeu.current = true;
        capturar(pointerId);
      }
      definirVista(vista.current.zoom, a.ox + dx, a.oy + dy);
      return;
    }
    const p = paraMapa(clientX, clientY);
    const zoom = vista.current.zoom;
    if (a.tipo === "selecao") {
      const c = {
        x: Math.min(a.x, p.x),
        y: Math.min(a.y, p.y),
        w: Math.abs(p.x - a.x),
        h: Math.abs(p.y - a.y),
      };
      setCaixa(c);
      if (c.w * zoom < 3 && c.h * zoom < 3) return;
      const dentro = (i: { x: number; y: number }) =>
        i.x >= c.x && i.x <= c.x + c.w && i.y >= c.y && i.y <= c.y + c.h;
      onSelecaoEditor?.(
        [...new Set([...a.mesas, ...dados.mesas.filter(dentro).map((m) => m.id)])],
        [...new Set([...a.elementos, ...dados.elementos.filter(dentro).map((el) => el.id)])],
      );
      return;
    }
    if (!a.mudou && Math.hypot(clientX - a.clientX, clientY - a.clientY) < 3) return;
    // Um deslocamento comum preserva os espaçamentos, inclusive junto às bordas.
    const xs = a.itens.map((i) => i.x);
    const ys = a.itens.map((i) => i.y);
    const dx = Math.min(
      largura - 20 - Math.max(...xs),
      Math.max(20 - Math.min(...xs), encaixar(a.ax + p.x - a.x) - a.ax),
    );
    const dy = Math.min(
      altura - 20 - Math.max(...ys),
      Math.max(20 - Math.min(...ys), encaixar(a.ay + p.y - a.y) - a.ay),
    );
    if (dx === ultimaPos.current.x && dy === ultimaPos.current.y) return;
    if (!a.mudou && dx === 0 && dy === 0) return;
    ultimaPos.current = { x: dx, y: dy };
    onMoverGrupo?.(
      a.itens.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy })),
      !a.mudou,
    );
    a.mudou = true;
  }
  const processarRef = useRef(processar);
  processarRef.current = processar;

  function onPointerMove(e: React.PointerEvent) {
    if (!arrasto.current || !dedos.current.has(e.pointerId)) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { pointerId } = e;
    if (quadro.current !== null) return;
    quadro.current = requestAnimationFrame(() => {
      quadro.current = null;
      const p = dedos.current.get(pointerId);
      if (p) processarRef.current(p.x, p.y, pointerId);
    });
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!dedos.current.has(e.pointerId)) return;
    if (quadro.current !== null) {
      cancelAnimationFrame(quadro.current);
      quadro.current = null;
    }
    const tipo = arrasto.current?.tipo;
    if (e.type !== "pointercancel" && tipo && tipo !== "pinca")
      processar(e.clientX, e.clientY, e.pointerId);
    dedos.current.delete(e.pointerId);
    const el = containerRef.current;
    if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const resto = [...dedos.current.values()][0];
    if (tipo === "pinca" && resto) {
      // Soltou um dedo: o outro continua arrastando o mapa, sem salto.
      const v = vista.current;
      arrasto.current = {
        tipo: "panorama",
        x: resto.x,
        y: resto.y,
        ox: v.x,
        oy: v.y,
        mudou: true,
      };
      return;
    }
    arrasto.current = null;
    setCaixa(null);
    if (tipo === "grupo") salvarAgora();
  }

  function onClick(e: React.MouseEvent) {
    if (modo === "tv" || arrastou.current) return;
    const alvo = e.target as Element;
    if (alvo.closest("[data-controles]")) return;
    if (onMarcarPonto) {
      onMarcarPonto(paraMapa(e.clientX, e.clientY));
      return;
    }
    if (modo === "editor" || !onClickMesa) return;
    const g = alvo.closest("[data-mesa-id]");
    const mesa = g && dados.mesas.find((m) => m.id === g.getAttribute("data-mesa-id"));
    if (!mesa) return;
    const dim = dimensoesMesa(mesa);
    const tamanho =
      (mesa.forma === "redonda" ? dim.raio * 2 : Math.min(dim.w, dim.h)) * vista.current.zoom;
    if (tipoPonteiro.current === "touch" && tamanho < TOQUE_MINIMO) {
      const rect = containerRef.current!.getBoundingClientRect();
      zoomEm(0.26, e.clientX - rect.left, e.clientY - rect.top, true);
      return;
    }
    onClickMesa(mesa);
  }

  const mostrarGrade = modo === "editor" && gradeVisivel;
  const situacao = useMemo(
    () => situacaoDasMesas({ mesas: dados.mesas, reservas: dados.reservas }),
    [dados.mesas, dados.reservas],
  );
  const setSelecionadas = useMemo(() => new Set(selecionadas), [selecionadas]);
  const setDestacadas = useMemo(() => new Set(destacadas), [destacadas]);

  return (
    <PaletaCtx.Provider value={pal}>
      <div
        ref={containerRef}
        tabIndex={modo === "editor" ? 0 : undefined}
        aria-label="Mapa do salão"
        className={cn("relative w-full overflow-hidden rounded-xl border select-none", className)}
        style={{
          touchAction: "none",
          WebkitTouchCallout: "none",
          backgroundColor: classico ? "#fbf7ec" : cfg.corFundo,
          cursor: modo === "operacao" || ferramenta === "mover" ? "grab" : undefined,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
      >
        <div
          ref={camadaRef}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: totalW,
            height: totalH,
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
              <linearGradient id={brilho} x1="0" y1="0" x2="0.8" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity=".28" />
                <stop offset=".45" stopColor="#fff" stopOpacity=".03" />
                <stop offset="1" stopColor="#000" stopOpacity=".18" />
              </linearGradient>
              <pattern
                id={`grade-${grade}`}
                width={grade}
                height={grade}
                patternUnits="userSpaceOnUse"
              >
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
              <rect x={minX} y={minY} width={totalW} height={totalH} fill="#fbf7ec" />
            ) : null}
            <rect width={largura} height={altura} fill={cfg.corFundo} />
            {cfg.opacidadePlanta > 0 ? (
              <svg
                data-planta="1"
                x={0}
                y={0}
                width={largura}
                height={altura}
                viewBox="31 166 1385 708"
                preserveAspectRatio="none"
                opacity={cfg.opacidadePlanta}
                pointerEvents="none"
              >
                <image href="/planta-salao.webp" x={0} y={0} width={1448} height={1086} />
              </svg>
            ) : null}
            {mostrarGrade ? (
              <rect
                width={largura}
                height={altura}
                fill={`url(#grade-forte-${grade})`}
                pointerEvents="none"
              />
            ) : null}
            <rect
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
                data-elemento-id={el.id}
                style={modo === "editor" && !el.travado ? { cursor: "move" } : undefined}
              >
                <GraficoElemento el={el} selecionado={elementosSelecionados.includes(el.id)} />
              </g>
            ))}

            {dados.mesas.map((mesa) => {
              const info = situacao.get(mesa.id);
              const real = info?.status ?? "disponivel";
              // Falta de lugares é assunto da recepção; na TV a mesa está apenas reservada.
              const status = modo === "tv" && real === "atencao" ? "reservada" : real;
              const escolhida = setSelecionadas.has(mesa.id);
              return (
                <NoMesa
                  key={mesa.id}
                  mesa={mesa}
                  extras={modo === "editor" ? 0 : (info?.extras ?? 0)}
                  cor={
                    modo !== "editor" && escolhida && status === "disponivel"
                      ? COR_EM_RESERVA
                      : cfg.cores[status]
                  }
                  brilho={brilho}
                  selecionada={escolhida}
                  destacada={setDestacadas.has(mesa.id)}
                  tv={modo === "tv"}
                />
              );
            })}
            {caixa ? (
              <rect
                x={caixa.x}
                y={caixa.y}
                width={caixa.w}
                height={caixa.h}
                fill="#facc1533"
                stroke="#facc15"
                strokeWidth={2 / vista.current.zoom}
                pointerEvents="none"
              />
            ) : null}
            {sobreposicao}
          </svg>
        </div>

        {modo !== "tv" ? (
          <div
            data-controles
            className="absolute right-2 bottom-2 flex cursor-default items-center gap-1 rounded-xl border bg-card p-1 shadow-lg sm:right-3 sm:bottom-3"
          >
            <span
              ref={rotuloZoom}
              className="hidden w-12 text-center text-xs text-muted-foreground tabular-nums sm:block"
            />
            <button
              type="button"
              className="grid size-10 place-items-center rounded-lg hover:bg-accent sm:size-9"
              onClick={() => zoomNoCentro(1 / 1.35)}
              aria-label="Afastar"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              className="grid size-10 place-items-center rounded-lg hover:bg-accent sm:size-9"
              onClick={() => zoomNoCentro(1.35)}
              aria-label="Aproximar"
            >
              <Plus className="size-4" />
            </button>
            <button
              type="button"
              className="h-10 rounded-lg px-3 text-xs font-medium hover:bg-accent sm:h-9"
              onClick={() => {
                mexeu.current = false;
                ajustarTela(true);
              }}
            >
              Ver tudo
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
          <path d="M -18 -6 a 18 18 0 0 0 36 0" fill="none" stroke={pal.ouro} strokeWidth={5} />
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

      <text x={40} y={altura + mg.b - 110} fontSize={56} letterSpacing={16} fill={pal.ouro}>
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
      <g transform={`translate(${largura + mg.s - 60} ${altura + mg.b - 80}) rotate(200)`}>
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

/**
 * Cadeiras em vista superior. Todos os assentos da mesa viram um único traçado
 * (e os encostos, outro), para o mapa ter poucos nós mesmo com o salão cheio.
 */
function tracarCadeiras(mesa: Mesa, cadeiras: number) {
  const dim = dimensoesMesa(mesa);
  const n = Math.max(0, Math.round(cadeiras));
  const lugares: Array<{ x: number; y: number; giro: number }> = [];
  let t: number;
  if (mesa.forma === "redonda") {
    const dist = dim.raio * 1.4;
    t = Math.max(4, Math.min(dim.raio * 0.48, ((Math.PI * 2 * dist) / Math.max(1, n)) * 0.76));
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2;
      lugares.push({ x: Math.sin(a) * dist, y: -Math.cos(a) * dist, giro: a + Math.PI });
    }
  } else {
    const cima = Math.ceil(n / 2);
    const baixo = n - cima;
    t = Math.max(4, Math.min(dim.h * 0.35, (dim.w / (Math.max(cima, baixo) + 1)) * 0.7));
    for (const [q, sinal] of [
      [cima, -1],
      [baixo, 1],
    ] as const)
      for (let i = 0; i < q; i++)
        lugares.push({
          x: -dim.w / 2 + (dim.w / (q + 1)) * (i + 1),
          y: sinal * (dim.h / 2 + t * 0.75),
          giro: sinal < 0 ? Math.PI : 0,
        });
  }
  const m = t * 0.36;
  let assentos = "";
  let encostos = "";
  for (const l of lugares) {
    const c = Math.cos(l.giro);
    const s = Math.sin(l.giro);
    const p = (x: number, y: number) =>
      `${(l.x + x * c - y * s).toFixed(1)} ${(l.y + x * s + y * c).toFixed(1)}`;
    assentos += `M${p(-m, -m)}L${p(m, -m)}L${p(m, m)}L${p(-m, m)}Z`;
    encostos += `M${p(-t * 0.43, t * 0.25)}Q${p(0, t * 0.57)} ${p(t * 0.43, t * 0.25)}`;
  }
  return { assentos, encostos, t };
}

const NoMesa = memo(function NoMesa({
  mesa,
  extras,
  cor,
  brilho,
  selecionada,
  destacada,
  tv,
}: {
  mesa: Mesa;
  extras: number;
  cor: string;
  brilho: string;
  selecionada: boolean;
  destacada: boolean;
  tv: boolean;
}) {
  const pal = usePaleta();
  const classico = pal === TEMAS.classico;
  const dim = dimensoesMesa(mesa);
  const redonda = mesa.forma === "redonda";
  const cadeiras = mesa.cadeiras + extras;
  const { assentos, encostos, t } = tracarCadeiras(mesa, cadeiras);
  const traco = selecionada
    ? "#fff7d6"
    : destacada
      ? classico
        ? "#111827"
        : "#f8fafc"
      : classico
        ? pal.ouro
        : "#ffffff66";
  const larguraTraco = selecionada ? 9 : destacada ? 5 : 2;
  const fonteBase = redonda ? dim.raio * 0.78 : Math.min(dim.w, dim.h) * 0.6;
  const fonte = Math.min(
    fonteBase,
    (redonda ? dim.raio * 1.45 : dim.w * 0.8) / (String(mesa.numero).length * 0.65),
  );
  const corCadeira = classico ? pal.ouro : cor;
  return (
    <g
      transform={`translate(${mesa.x} ${mesa.y}) rotate(${mesa.rot})`}
      data-mesa-id={mesa.id}
      style={tv ? undefined : { cursor: "pointer" }}
    >
      <title>{`Mesa ${mesa.numero}, ${cadeiras} cadeiras${extras ? ` (${extras} extras)` : ""}`}</title>
      <path
        d={assentos}
        fill={corCadeira}
        stroke={corCadeira}
        strokeWidth={t * 0.28}
        strokeLinejoin="round"
      />
      <path
        d={encostos}
        fill="none"
        stroke="#0b1210"
        strokeOpacity={0.6}
        strokeWidth={t * 0.18}
        strokeLinecap="round"
      />
      {redonda ? (
        <>
          <circle cy={5} r={dim.raio + 2} fill="#000" opacity={0.28} />
          <circle
            data-tampo="1"
            r={dim.raio}
            fill={cor}
            stroke={traco}
            strokeWidth={larguraTraco}
          />
          <circle
            r={dim.raio * 0.84}
            fill={`url(#${brilho})`}
            stroke={classico ? pal.ouro : "#ffffff"}
            strokeOpacity={classico ? 0.5 : 0.28}
            strokeWidth={Math.max(1.5, dim.raio * 0.05)}
          />
        </>
      ) : (
        <>
          <rect
            x={-dim.w / 2 - 2}
            y={-dim.h / 2 + 4}
            width={dim.w + 4}
            height={dim.h + 2}
            rx={14}
            fill="#000"
            opacity={0.28}
          />
          <rect
            data-tampo="1"
            x={-dim.w / 2}
            y={-dim.h / 2}
            width={dim.w}
            height={dim.h}
            rx={12}
            fill={cor}
            stroke={traco}
            strokeWidth={larguraTraco}
          />
          <rect
            x={-dim.w / 2 + 7}
            y={-dim.h / 2 + 7}
            width={Math.max(1, dim.w - 14)}
            height={Math.max(1, dim.h - 14)}
            rx={8}
            fill={`url(#${brilho})`}
            stroke="#fff"
            strokeOpacity={0.3}
            strokeWidth={1.5}
          />
        </>
      )}
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill={cor === COR_EM_RESERVA ? "#1c1917" : pal.numeroMesa}
        fontSize={Math.round(fonte * (tv ? 1.05 : 1))}
        fontWeight={800}
        letterSpacing={1}
        transform={`rotate(${-mesa.rot})`}
      >
        {String(mesa.numero).padStart(2, "0")}
      </text>
    </g>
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
          <line key={`a${i}`} x1={px0 + i * passo} y1={py0} x2={px0 + i * passo - lh} y2={py1} />
        ))}
        {Array.from({ length: Math.ceil((lw + lh) / passo) }).map((_, i) => (
          <line key={`b${i}`} x1={px0 - lh + i * passo} y1={py0} x2={px0 + i * passo} y2={py1} />
        ))}
      </g>
      <rect x={px0} y={py0} width={lw} height={lh} fill="none" stroke={TRACO} strokeWidth={2.5} />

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

const GraficoElemento = memo(function GraficoElemento({
  el,
  selecionado,
}: {
  el: Elemento;
  selecionado: boolean;
}) {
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
});

type Contagem = Partial<Record<"disponivel" | "reservada" | "indisponivel" | "atencao", number>>;

/** Cores do mapa; com `contagem`, mostra também quantas mesas há em cada situação. */
export function Legenda({
  className,
  cores,
  contagem,
}: {
  className?: string;
  cores?: CoresMesa;
  contagem?: Contagem;
}) {
  const p = cores ?? CORES_STATUS;
  const itens = [
    { cor: p.disponivel, texto: "Disponível", n: contagem?.disponivel },
    { cor: COR_EM_RESERVA, texto: "Em reserva", n: undefined },
    { cor: p.reservada, texto: "Reservada", n: contagem?.reservada },
    { cor: p.indisponivel, texto: "Indisponível", n: contagem?.indisponivel },
    { cor: p.atencao, texto: "Faltam lugares", n: contagem?.atencao },
  ].filter((i) => !contagem || i.texto !== "Faltam lugares" || i.n);
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm", className)}>
      {itens.map((i) => (
        <li key={i.texto} className="flex items-center gap-2">
          <span className="size-3 rounded-full" style={{ backgroundColor: i.cor }} />
          {i.n !== undefined ? <b className="tabular-nums">{i.n}</b> : null}
          <span className="text-muted-foreground">{i.texto}</span>
        </li>
      ))}
    </ul>
  );
}
