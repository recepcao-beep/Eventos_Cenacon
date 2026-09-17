import type { ConfigRotas, DadosEvento, Mesa, PontoRota } from "./tipos";
import { configSalao } from "./tipos";

export interface RotaMesa {
  mesaId: string;
  numero: number;
  andar: 0 | 1;
  pontos: PontoRota[];
  escada: string | null;
  motivo?: string;
}
export interface RotasSalao {
  config: ConfigRotas;
  rotas: RotaMesa[];
}

export function configRotas(d: DadosEvento): ConfigRotas {
  const c = configSalao(d.config);
  const escadas = d.elementos.filter((e) => e.tipo === "escada");
  const limite = escadas.length
    ? escadas.reduce((s, e) => s + e.x, 0) / escadas.length
    : c.largura * 0.225;
  const entrada = { x: c.largura * 0.245, y: c.altura * 0.5 };
  if (!d.rotas) return { entrada, limiteMezanino: limite, folga: 4 };
  const antiga =
    Math.abs(d.rotas.entrada.x - d.rotas.limiteMezanino / 2) < 1 &&
    Math.abs(d.rotas.entrada.y - (c.altura - 80)) < 1;
  return antiga ? { ...d.rotas, entrada } : d.rotas;
}

type Obstaculo = {
  andar: 0 | 1;
  x: number;
  y: number;
  rx: number;
  ry: number;
  angulo: number;
  circulo: boolean;
};
const andarDe = (x: number, limite: number): 0 | 1 => (x < limite ? 1 : 0);

/** Caminhos no térreo e no mezanino. Só as escadas ligam os dois andares. */
export function calcularRotas(d: DadosEvento): RotasSalao {
  const c = configSalao(d.config),
    cfg = configRotas(d);
  const passo = 20 * Math.max(1, Math.ceil(Math.max(c.largura, c.altura) / 6000));
  const nx = Math.floor(c.largura / passo) + 1,
    ny = Math.floor(c.altura / passo) + 1,
    camada = nx * ny,
    total = camada * 2;
  const indice = (x: number, y: number, andar: number) =>
    andar * camada + Math.round(y / passo) * nx + Math.round(x / passo);
  const ponto = (i: number): PontoRota => ({
    x: ((i % camada) % nx) * passo,
    y: Math.floor((i % camada) / nx) * passo,
    andar: i >= camada ? 1 : 0,
  });
  const obstaculos: Obstaculo[] = [];
  const margem = Math.max(0, cfg.folga);
  for (const m of d.mesas) {
    const rx =
      m.forma === "redonda"
        ? (m.raio ?? 58) * 1.64
        : (m.w ?? Math.max(110, Math.ceil(m.cadeiras / 2) * 40)) / 2;
    const ry = m.forma === "redonda" ? rx : (m.h ?? 70) / 2 + (m.h ?? 70) * 0.45;
    obstaculos.push({
      andar: andarDe(m.x, cfg.limiteMezanino),
      x: m.x,
      y: m.y,
      rx: rx + margem,
      ry: ry + margem,
      angulo: (m.rot * Math.PI) / 180,
      circulo: m.forma === "redonda",
    });
  }
  for (const e of d.elementos) {
    if (!["divisoria", "bar", "buffet", "palco", "banheiro"].includes(e.tipo)) continue;
    const andar =
      e.tipo === "divisoria" && Math.abs(e.x - cfg.limiteMezanino) < 160
        ? 1
        : andarDe(e.x, cfg.limiteMezanino);
    obstaculos.push({
      andar,
      x: e.x,
      y: e.y,
      rx: e.w / 2 + margem,
      ry: e.h / 2 + margem,
      angulo: (e.rot * Math.PI) / 180,
      circulo: false,
    });
  }
  // Índice espacial: a busca não precisa testar todos os móveis a cada passo.
  const baldes = new Map<string, Obstaculo[]>();
  for (const o of obstaculos) {
    const r = Math.hypot(o.rx, o.ry);
    for (let x = Math.floor((o.x - r) / 200); x <= Math.floor((o.x + r) / 200); x++)
      for (let y = Math.floor((o.y - r) / 200); y <= Math.floor((o.y + r) / 200); y++) {
        const k = `${o.andar}:${x}:${y}`;
        const b = baldes.get(k) ?? [];
        b.push(o);
        baldes.set(k, b);
      }
  }
  const livre = (p: PontoRota) => {
    if (
      p.x < 20 ||
      p.y < 20 ||
      p.x > c.largura - 20 ||
      p.y > c.altura - 20 ||
      (p.andar === 1 && p.x > cfg.limiteMezanino)
    )
      return false;
    return !(baldes.get(`${p.andar}:${Math.floor(p.x / 200)}:${Math.floor(p.y / 200)}`) ?? []).some(
      (o) => {
        const dx = p.x - o.x,
          dy = p.y - o.y,
          co = Math.cos(o.angulo),
          si = Math.sin(o.angulo);
        const x = dx * co + dy * si,
          y = -dx * si + dy * co;
        return o.circulo
          ? x * x + y * y <= o.rx * o.rx
          : Math.abs(x) <= o.rx && Math.abs(y) <= o.ry;
      },
    );
  };
  const segmentoLivre = (a: PontoRota, b: PontoRota) => {
    if (a.andar !== b.andar) return false;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
    for (let j = 0; j <= n; j++)
      if (
        !livre({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n, andar: a.andar })
      )
        return false;
    return true;
  };
  const bloqueado = new Uint8Array(total);
  for (let i = 0; i < total; i++) bloqueado[i] = livre(ponto(i)) ? 0 : 1;
  const perto = (p: PontoRota, raio = passo * 3) => {
    let melhor = -1,
      dist = Infinity;
    for (
      let x = Math.max(0, Math.floor((p.x - raio) / passo));
      x <= Math.min(nx - 1, Math.ceil((p.x + raio) / passo));
      x++
    )
      for (
        let y = Math.max(0, Math.floor((p.y - raio) / passo));
        y <= Math.min(ny - 1, Math.ceil((p.y + raio) / passo));
        y++
      ) {
        const i = p.andar * camada + y * nx + x;
        const q = ponto(i);
        const dd = Math.hypot(q.x - p.x, q.y - p.y);
        if (dd < dist && !bloqueado[i] && segmentoLivre(p, q)) {
          melhor = i;
          dist = dd;
        }
      }
    return melhor;
  };
  const origem: PontoRota = { ...cfg.entrada, andar: 0 };
  const inicio = perto(origem);
  const links = new Map<
    number,
    Array<{ destino: number; nome: string; de: PontoRota; para: PontoRota }>
  >();
  for (const e of d.elementos.filter((e) => e.tipo === "escada")) {
    const ang = (e.rot * Math.PI) / 180,
      dx = Math.cos(ang) * (e.w / 2 + 60),
      dy = Math.sin(ang) * (e.w / 2 + 60);
    const baixo: PontoRota = { x: e.x + dx, y: e.y + dy, andar: 0 };
    const cima: PontoRota = { x: e.x - dx, y: e.y - dy, andar: 1 };
    const a = perto(baixo),
      b = perto(cima);
    if (a < 0 || b < 0) continue;
    const nome = e.texto || `escada ${e.y < c.altura / 2 ? "superior" : "inferior"}`;
    links.set(a, [...(links.get(a) ?? []), { destino: b, nome, de: baixo, para: cima }]);
  }
  const dist = new Float64Array(total).fill(Infinity),
    prev = new Int32Array(total).fill(-1);
  const transicoes = new Map<number, { nome: string; de: PontoRota; para: PontoRota }>();
  const heap: Array<[number, number]> = [];
  function inserir(i: number, custo: number) {
    let k = heap.length;
    heap.push([i, custo]);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p]![1] <= custo) break;
      heap[k] = heap[p]!;
      k = p;
    }
    heap[k] = [i, custo];
  }
  function retirar() {
    const r = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      let k = 0;
      while (k * 2 + 1 < heap.length) {
        let ch = k * 2 + 1;
        if (ch + 1 < heap.length && heap[ch + 1]![1] < heap[ch]![1]) ch++;
        if (heap[ch]![1] >= last[1]) break;
        heap[k] = heap[ch]!;
        k = ch;
      }
      heap[k] = last;
    }
    return r;
  }
  if (inicio >= 0) {
    dist[inicio] = 0;
    inserir(inicio, 0);
  }
  while (heap.length) {
    const [i, custo] = retirar();
    if (custo !== dist[i]) continue;
    const p = ponto(i);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = p.x + dx! * passo,
        y = p.y + dy! * passo;
      if (x < 0 || y < 0 || x > (nx - 1) * passo || y > (ny - 1) * passo) continue;
      const j = indice(x, y, p.andar);
      if (bloqueado[j] || dist[j]! <= custo + passo || !segmentoLivre(p, ponto(j))) continue;
      dist[j] = custo + passo;
      prev[j] = i;
      inserir(j, dist[j]!);
    }
    for (const link of links.get(i) ?? []) {
      const j = link.destino,
        novo = custo + Math.hypot(link.para.x - link.de.x, link.para.y - link.de.y) + passo * 4;
      if (novo >= dist[j]!) continue;
      dist[j] = novo;
      prev[j] = i;
      transicoes.set(j, link);
      inserir(j, novo);
    }
  }
  function rota(m: Mesa): RotaMesa {
    const andar = andarDe(m.x, cfg.limiteMezanino);
    const base = {
      mesaId: m.id,
      numero: m.numero,
      andar,
      pontos: [] as PontoRota[],
      escada: null as string | null,
    };
    if (inicio < 0)
      return {
        ...base,
        motivo: "A entrada está sobre um obstáculo ou fora do salão. Ajuste o ponto de partida.",
      };
    const raio =
      m.forma === "redonda"
        ? (m.raio ?? 58) * 1.64 + margem
        : Math.hypot(
            (m.w ?? Math.max(110, Math.ceil(m.cadeiras / 2) * 40)) / 2,
            (m.h ?? 70) * 0.95,
          ) + margem;
    let fim = -1,
      melhor = Infinity;
    for (
      let x = Math.max(0, Math.floor((m.x - raio - passo * 2) / passo));
      x <= Math.min(nx - 1, Math.ceil((m.x + raio + passo * 2) / passo));
      x++
    )
      for (
        let y = Math.max(0, Math.floor((m.y - raio - passo * 2) / passo));
        y <= Math.min(ny - 1, Math.ceil((m.y + raio + passo * 2) / passo));
        y++
      ) {
        const i = andar * camada + y * nx + x;
        const q = ponto(i);
        const dd = Math.hypot(q.x - m.x, q.y - m.y);
        if (dd > raio + passo * 1.6 || !Number.isFinite(dist[i])) continue;
        const custo = dist[i]! + dd * 2;
        if (custo < melhor) {
          melhor = custo;
          fim = i;
        }
      }
    if (fim < 0)
      return {
        ...base,
        motivo:
          andar === 1
            ? "Sem passagem até esta mesa. Confira a escada e os corredores do mezanino."
            : "Sem passagem até esta mesa. Ajuste os corredores entre os móveis.",
      };
    const inverso: PontoRota[] = [];
    let escada: string | null = null;
    for (let i = fim; i >= 0; i = prev[i]!) {
      inverso.push(ponto(i));
      const anterior = prev[i]!;
      if (anterior >= 0 && ponto(anterior).andar !== ponto(i).andar) {
        const t = transicoes.get(i);
        if (t) {
          inverso.push(t.para, t.de);
          escada = t.nome;
        }
      }
    }
    const pontos = [origem, ...inverso.reverse()];
    const simples = pontos.filter((p, i) => {
      const a = pontos[i - 1],
        b = pontos[i + 1];
      if (!a || !b || a.andar !== p.andar || b.andar !== p.andar) return true;
      return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 0.1;
    });
    // Retira os pequenos degraus da malha sem cortar móveis nem trocar de andar.
    const suave: PontoRota[] = [];
    for (let i = 0; i < simples.length;) {
      const a = simples[i]!;
      suave.push(a);
      if (i === simples.length - 1) break;
      let fim = i + 1;
      for (let j = i + 1; j < simples.length && simples[j]!.andar === a.andar; j++) {
        if (segmentoLivre(a, simples[j]!)) fim = j;
      }
      i = fim;
    }
    return { ...base, pontos: suave, escada };
  }
  return { config: cfg, rotas: d.mesas.map(rota) };
}
