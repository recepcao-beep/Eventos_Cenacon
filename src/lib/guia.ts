import { montarNavegacao } from "./navegacao";
import type { DadosEvento } from "./tipos";
import type { RotasSalao } from "./rotas";

/** Guia autônomo: inclui somente desenho, mesas e trajetos; não inclui hóspedes ou reservas. */
export async function baixarGuia(dados: DadosEvento, calculo: RotasSalao, original: SVGSVGElement) {
  const svg = original.cloneNode(true) as SVGSVGElement;
  svg.querySelectorAll("[data-caminho]").forEach((e) => e.remove());
  for (const imagem of svg.querySelectorAll("image")) {
    const href = imagem.getAttribute("href");
    if (!href || href.startsWith("data:")) continue;
    const resposta = await fetch(href);
    if (!resposta.ok) throw new Error("Imagem indisponível");
    const blob = await resposta.blob();
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    imagem.setAttribute("href", url);
  }
  svg.setAttribute("id", "mapa");
  svg.setAttribute("style", "width:100%;height:100%;display:block;touch-action:none");
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.removeAttribute("class");
  const pacote = {
    nome: dados.evento.nome,
    gerado: new Date().toLocaleString("pt-BR"),
    entrada: calculo.config.entrada,
    mesas: dados.mesas.map((m) => ({ id: m.id, numero: m.numero, x: m.x, y: m.y })),
    rotas: calculo.rotas,
  };
  const json = JSON.stringify(pacote).replaceAll("<", "\\u003c");
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Guia das mesas</title>
<style>*{box-sizing:border-box}body{margin:0;background:#0b1220;color:#f8fafc;font:16px system-ui,sans-serif}header,footer{padding:16px;max-width:1400px;margin:auto}h1{font-size:22px;margin:0 0 4px}p{margin:8px 0;color:#cbd5e1;font-size:14px}label{font-weight:600}input,button{font:inherit;border-radius:8px;border:1px solid #475569;padding:10px;background:#1e293b;color:#fff}input{width:120px;margin:8px}button{cursor:pointer}nav{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}main{height:65vh;min-height:360px;background:#0a0a0a;border:1px solid #334155;overflow:hidden}.aviso{color:#fbbf24}#estado{min-height:40px}@media(max-width:600px){h1{font-size:18px}header{padding:12px}main{height:60vh}}</style>
<header><h1 id="titulo">Guia das mesas</h1><p>Entrada no térreo · junto à divisória central</p><label>Mesa <input id="numero" type="number" min="1" inputmode="numeric" placeholder="67" aria-label="Número da mesa"></label><div id="estado" aria-live="polite">Digite uma mesa ou toque no mapa.</div><nav><button id="navegar" disabled>Iniciar navegação guiada</button><button id="mais" aria-label="Aproximar">+</button><button id="menos" aria-label="Afastar">−</button><button id="ajustar">Ajustar rota</button><button id="inteiro">Salão inteiro</button></nav></header>
<main>${svg.outerHTML}</main><footer><p><span style="color:#38bdf8">● Térreo</span> · <span style="color:#fb923c">● Mezanino</span> · Tracejado branco: escada. Arraste o mapa para explorar.</p><p>Guia fixo, sem GPS. Confira o percurso no salão. Mudou o layout? Gere um novo guia.</p><p id="versao"></p></footer>
<script type="application/json" id="dados">${json}</script>
<script>
const montarNavegacao = ${montarNavegacao.toString()};
const d=JSON.parse(document.getElementById('dados').textContent),svg=document.getElementById('mapa'),ns='http://www.w3.org/2000/svg';
document.getElementById('titulo').textContent='Guia · '+d.nome;document.getElementById('versao').textContent='Gerado em '+d.gerado;
const inicial=svg.getAttribute('viewBox').split(/\\s+/).map(Number);let caixa=[...inicial],atual=null,destino=null;
function view(v){caixa=v;svg.setAttribute('viewBox',v.join(' '));}
function no(tag,attrs,text){const e=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;return e;}
function desenhar(r,m){svg.querySelector('[data-guia]')?.remove();const g=no('g',{'data-guia':'1','pointer-events':'none'});const pts=r?.pontos||[];
for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],troca=a.andar!==b.andar,path='M '+a.x+' '+a.y+' L '+b.x+' '+b.y;g.append(no('path',{d:path,fill:'none',stroke:'#0f172a','stroke-width':18,'stroke-linecap':'round'}));g.append(no('path',{d:path,fill:'none',stroke:troca?'#fff':b.andar===1?'#fb923c':'#38bdf8','stroke-width':10,'stroke-linecap':'round','stroke-dasharray':troca?'12 10':'none'}));}
g.append(no('circle',{cx:d.entrada.x,cy:d.entrada.y,r:26,fill:'#38bdf8',stroke:'#fff','stroke-width':5}));g.append(no('text',{x:d.entrada.x,y:d.entrada.y-45,'text-anchor':'middle','font-size':36,fill:'#fff',stroke:'#0f172a','stroke-width':8,'paint-order':'stroke'},'ENTRADA · TÉRREO'));
if(m&&pts.length){g.append(no('circle',{cx:m.x,cy:m.y,r:115,fill:'none',stroke:'#fff','stroke-width':7,'stroke-dasharray':'16 10'}));g.append(no('text',{x:m.x,y:m.y-145,'text-anchor':'middle','font-size':42,fill:'#fff',stroke:'#0f172a','stroke-width':8,'paint-order':'stroke'},'MESA '+m.numero));}svg.append(g);}
function ajustar(){if(!atual?.pontos.length||!destino)return view([...inicial]);const p=[...atual.pontos,destino],xs=p.map(p=>p.x),ys=p.map(p=>p.y),x=Math.min(...xs)-180,y=Math.min(...ys)-180;view([x,y,Math.max(500,Math.max(...xs)-x+180),Math.max(400,Math.max(...ys)-y+180)]);}
function escolher(){const numero=Number(document.getElementById('numero').value);destino=d.mesas.find(m=>m.numero===numero);atual=d.rotas.find(r=>r.mesaId===destino?.id);const e=document.getElementById('estado');e.className=atual?.motivo?'aviso':'';
e.textContent=!numero?'Digite uma mesa ou toque no mapa.':!destino?'Mesa não encontrada.':atual?.motivo?'Mesa '+numero+': '+atual.motivo:'Mesa '+numero+' · '+(atual.andar===1?'Mezanino. Siga o azul até a '+atual.escada+', suba e continue pelo laranja.':'Térreo. Siga o caminho azul até a mesa.');document.getElementById('navegar').disabled=!atual?.pontos.length;desenhar(atual,destino);ajustar();}
document.getElementById('numero').addEventListener('input',escolher);document.getElementById('ajustar').onclick=ajustar;document.getElementById('inteiro').onclick=()=>view([...inicial]);
function zoom(f){const [x,y,w,h]=caixa;view([x+w*(1-f)/2,y+h*(1-f)/2,w*f,h*f]);}document.getElementById('mais').onclick=()=>zoom(.8);document.getElementById('menos').onclick=()=>zoom(1.25);
let arrasto=null;svg.addEventListener('pointerdown',e=>{arrasto={x:e.clientX,y:e.clientY,box:[...caixa],mat:svg.getScreenCTM().inverse(),alvo:e.target.closest('[data-mesa-id]'),moveu:false};svg.setPointerCapture(e.pointerId);});
svg.addEventListener('pointermove',e=>{if(!arrasto)return;const dx=e.clientX-arrasto.x,dy=e.clientY-arrasto.y;if(Math.hypot(dx,dy)>4)arrasto.moveu=true;view([arrasto.box[0]-dx*arrasto.mat.a-dy*arrasto.mat.c,arrasto.box[1]-dx*arrasto.mat.b-dy*arrasto.mat.d,arrasto.box[2],arrasto.box[3]]);});
svg.addEventListener('pointerup',e=>{if(arrasto&&!arrasto.moveu&&arrasto.alvo){const m=d.mesas.find(m=>m.id===arrasto.alvo.getAttribute('data-mesa-id'));if(m){document.getElementById('numero').value=m.numero;escolher();}}arrasto=null;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);});svg.addEventListener('pointercancel',()=>arrasto=null);
document.getElementById('navegar').onclick=()=>{if(!atual?.pontos.length)return;const host=document.createElement('div');document.body.append(host);const limpar=montarNavegacao(host,svg,atual,()=>limpar());};
desenhar(null,null);
</script></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "guia-mesas.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
