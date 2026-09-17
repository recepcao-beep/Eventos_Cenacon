import type { RotaMesa } from "./rotas";

/** Mantém todas as dependências dentro da função para reutilizar no guia offline. */
export function montarNavegacao(
  host: HTMLElement,
  original: SVGSVGElement,
  rota: RotaMesa,
  sair: () => void,
) {
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    :host{position:fixed;inset:0;z-index:1000;display:block;background:#09121d;color:white;font:16px system-ui,sans-serif}
    *{box-sizing:border-box}button{font:inherit;cursor:pointer;border:1px solid #506174;border-radius:14px;background:#213247;color:white;padding:12px 16px;min-height:48px}button:disabled{opacity:.4;cursor:default}
    .shell{height:100dvh;display:flex;flex-direction:column;max-width:900px;margin:auto;overflow:hidden}.top{z-index:2;padding:12px;background:#09121d}.banner{background:#16763d;border:1px solid #39a96c;border-radius:20px;padding:18px;box-shadow:0 12px 25px #0004}.row{display:flex;align-items:center;gap:14px}.symbol{font-size:42px;font-weight:700;width:52px;text-align:center}.title{font-size:clamp(22px,4vw,32px);font-weight:700;line-height:1.15}p{margin:8px 0 0;color:#dce9df;font-size:14px}.meta{display:flex;justify-content:space-between;gap:10px;margin:10px 3px 0;font-size:13px;color:#b8c9d8}
    .viewport{position:relative;flex:1;min-height:180px;overflow:hidden;background:#17222f;perspective:900px}.scene{width:100%;height:100%;transform:rotateX(20deg) scale(1.08);transform-origin:50% 75%}.arrow{position:absolute;left:50%;top:72%;transform:translate(-50%,-50%);width:74px;height:74px;border-radius:50%;background:#1686e99c;display:grid;place-items:center;box-shadow:0 0 0 14px #289aff20}.arrow svg{width:44px;height:44px}.zoom{position:absolute;right:12px;top:18px;display:grid;gap:8px}.zoom button{font-size:24px;width:48px;padding:4px;background:#142337e8}
    .bottom{z-index:2;padding:16px 16px max(16px,env(safe-area-inset-bottom));background:#142030;border-radius:22px 22px 0 0;box-shadow:0 -8px 24px #0005}.bottom .row{flex-wrap:wrap;justify-content:space-between}.controls{display:flex;gap:8px;margin-top:12px}.controls button:last-child{flex:1;background:#20854c;border-color:#31a35c;font-weight:700}.exit{background:#b52e2e;border-color:#d75252}.hint{font-size:12px;color:#b8c9d8;margin-top:10px}progress{width:100%;height:5px;accent-color:#41c885;margin:0 0 12px}
    @media(prefers-reduced-motion:no-preference){.scene g[data-camera]{transition:transform .35s ease}}
  </style><section class="shell" role="dialog" aria-modal="true" aria-label="Navegação guiada">
    <div class="top"><div class="banner" aria-live="polite"><div class="row"><span class="symbol"></span><div><div class="title"></div><p class="instruction"></p></div></div></div><div class="meta"><span class="destination"></span><span class="floor"></span></div></div>
    <div class="viewport"><svg class="scene" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice" aria-label="Mapa orientado para o próximo trecho"></svg><div class="arrow" aria-label="Posição da etapa, atualizada manualmente"><svg viewBox="0 0 50 50"><path d="M25 3L46 45L25 35L4 45Z" fill="white" stroke="#c7e6ff" stroke-width="2"/></svg></div><div class="zoom"><button aria-label="Aproximar navegação">+</button><button aria-label="Afastar navegação">−</button></div></div>
    <div class="bottom"><progress></progress><div class="row"><div><strong class="step"></strong><p class="hint">Avanço manual · sem localização em tempo real</p></div><button class="exit">Sair da navegação</button></div><div class="controls"><button class="back">Voltar etapa</button><button class="next">Concluí este trecho</button></div></div>
  </section>`;
  const ns = "http://www.w3.org/2000/svg";
  const scene = root.querySelector<SVGSVGElement>(".scene")!;
  const camera = document.createElementNS(ns, "g");
  camera.setAttribute("data-camera", "1");
  const copia = original.cloneNode(true) as SVGSVGElement;
  copia.querySelectorAll("[data-caminho], [data-guia]").forEach((el) => el.remove());
  // IDs exclusivos evitam compartilhar gradientes com o mapa que continua atrás.
  const prefixo = "nav-" + Math.random().toString(36).slice(2) + "-";
  const ids = new Map<string, string>();
  copia.querySelectorAll("[id]").forEach((el) => {
    const id = el.id;
    ids.set(id, prefixo + id);
    el.id = prefixo + id;
  });
  copia.querySelectorAll("*").forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      let v = a.value;
      for (const [id, novo] of ids) v = v.replaceAll(`url(#${id})`, `url(#${novo})`);
      if (v !== a.value) el.setAttribute(a.name, v);
    }
  });
  while (copia.firstChild) camera.append(copia.firstChild);
  scene.append(camera);
  const rotulos = Array.from(camera.querySelectorAll("[data-mesa-id] text")).map(el => ({el, base: el.getAttribute("transform") ?? ""}));
  const caminho = document.createElementNS(ns, "g");
  camera.append(caminho);
  const pts = rota.pontos.filter(
    (p, i, a) =>
      i === 0 ||
      p.andar !== a[i - 1]!.andar ||
      Math.hypot(p.x - a[i - 1]!.x, p.y - a[i - 1]!.y) > 0.5,
  );
  const trechos: SVGPathElement[] = [];
  for (let i = 1; i < pts.length; i++) {
    for (const [cor, largura] of [
      ["#071422", 24],
      [
        pts[i]!.andar !== pts[i - 1]!.andar ? "#fff" : pts[i]!.andar === 1 ? "#ffab52" : "#3ec3ff",
        12,
      ],
    ] as const) {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", `M ${pts[i - 1]!.x} ${pts[i - 1]!.y} L ${pts[i]!.x} ${pts[i]!.y}`);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", cor);
      p.setAttribute("stroke-width", String(largura));
      p.setAttribute("stroke-linecap", "round");
      caminho.append(p);
      if (largura === 12) trechos.push(p);
    }
  }
  let etapa = 0,
    zoom = 0.6;
  const total = Math.max(1, pts.length - 1);
  const titulo = root.querySelector<HTMLElement>(".title")!,
    instrucao = root.querySelector<HTMLElement>(".instruction")!,
    simbolo = root.querySelector<HTMLElement>(".symbol")!;
  const back = root.querySelector<HTMLButtonElement>(".back")!,
    next = root.querySelector<HTMLButtonElement>(".next")!;
  function atualizar() {
    const chegou = etapa >= total;
    const i = Math.min(etapa, Math.max(0, pts.length - 2)),
      a = pts[i] ?? { x: 0, y: 0, andar: 0 },
      b = pts[i + 1] ?? a;
    const heading = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const pos = chegou ? b : a;
    rotulos.forEach(({el, base}) => el.setAttribute("transform", `${base} rotate(${90+heading})`));
    const viewport = root.querySelector<HTMLElement>(".viewport")!;
    const largura = viewport.clientWidth || 400, altura = viewport.clientHeight || 600;
    scene.setAttribute("viewBox", `0 0 ${largura} ${altura}`);
    camera.setAttribute(
      "transform",
      `translate(${largura / 2} ${altura * .72}) scale(${zoom}) rotate(${-90 - heading}) translate(${-pos.x} ${-pos.y})`,
    );
    root.querySelector(".destination")!.textContent = `Mesa ${rota.numero}`;
    root.querySelector(".floor")!.textContent = pos.andar === 1 ? "Mezanino" : "Térreo";
    root.querySelector(".step")!.textContent = chegou
      ? `Mesa ${rota.numero} alcançada`
      : `Etapa ${etapa + 1} de ${total}`;
    const progress = root.querySelector<HTMLProgressElement>("progress")!;
    progress.max = total;
    progress.value = etapa;
    back.disabled = etapa === 0;
    next.textContent = chegou ? "Concluir navegação" : "Concluí este trecho";
    trechos.forEach((p, n) => p.setAttribute("opacity", n < etapa ? ".28" : "1"));
    if (chegou) {
      titulo.textContent = `Você chegou à mesa ${rota.numero}`;
      simbolo.textContent = "✓";
      instrucao.textContent = "Confira o número da mesa e acomode os hóspedes.";
      return;
    }
    if (a.andar !== b.andar) {
      titulo.textContent = "Suba a escada";
      simbolo.textContent = "↗";
      instrucao.textContent = `Use a ${rota.escada ?? "escada indicada"}. Avance a etapa quando estiver no mezanino.`;
      return;
    }
    const anterior = pts[i - 1];
    let giro = 0;
    if (anterior && anterior.andar === a.andar) {
      const h = (Math.atan2(a.y - anterior.y, a.x - anterior.x) * 180) / Math.PI;
      giro = ((heading - h + 540) % 360) - 180;
    }
    const curva = Math.abs(giro) > 30;
    titulo.textContent =
      etapa === 0
        ? "Comece por este corredor"
        : curva
          ? giro > 0
            ? "Vire à direita"
            : "Vire à esquerda"
          : "Siga em frente";
    simbolo.textContent = curva ? (giro > 0 ? "↱" : "↰") : "↑";
    instrucao.textContent =
      i === pts.length - 2
        ? `Siga o trecho destacado até a mesa ${rota.numero}.`
        : `Siga o trecho destacado. Toque em “Concluí este trecho” ao chegar à próxima mudança de direção.`;
  }
  back.onclick = () => {
    etapa = Math.max(0, etapa - 1);
    atualizar();
  };
  next.onclick = () => {
    if (etapa >= total) sair();
    else {
      etapa++;
      atualizar();
    }
  };
  root.querySelector<HTMLButtonElement>(".exit")!.onclick = sair;
  const botoes = root.querySelectorAll<HTMLButtonElement>(".zoom button");
  botoes[0]!.onclick = () => {
    zoom = Math.min(2, zoom * 1.25);
    atualizar();
  };
  botoes[1]!.onclick = () => {
    zoom = Math.max(0.25, zoom / 1.25);
    atualizar();
  };
  const anteriorFoco = document.activeElement as HTMLElement | null;
  const overflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  const key = (evento: Event) => {
    if (!(evento instanceof KeyboardEvent)) return;
    const e = evento;
    if (e.key === "Escape") {
      e.preventDefault();
      sair();
    }
    if (e.key === "Tab") {
      const bs = Array.from(root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      const n = bs.indexOf(root.activeElement as HTMLButtonElement);
      if (e.shiftKey && n <= 0) {
        e.preventDefault();
        bs.at(-1)?.focus();
      } else if (!e.shiftKey && n === bs.length - 1) {
        e.preventDefault();
        bs[0]?.focus();
      }
    }
  };
  const observer = new ResizeObserver(() => atualizar());
  observer.observe(root.querySelector(".viewport")!);
  root.addEventListener("keydown", key);
  atualizar();
  next.focus();
  return () => {
    observer.disconnect();
    root.removeEventListener("keydown", key);
    document.body.style.overflow = overflow;
    host.remove();
    anteriorFoco?.focus();
  };
}
