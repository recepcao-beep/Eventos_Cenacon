import type { Apartamento } from "./tipos";

export interface ProblemaImportacao {
  linha: number;
  texto: string;
  motivo: string;
}

export interface ResultadoLeitura {
  apartamentos: Apartamento[];
  problemas: ProblemaImportacao[];
}

const RE_APTO =
  /(?:apto|apartamento|uh|quarto)?\s*[:.]?\s*(\d{3,4})\b(?:.*?global\s*[:.]?\s*([A-Za-z0-9-]+))?/i;

function pareceCabecalho(linha: string) {
  return /(hóspedes na casa|hospedes na casa|relat[óo]rio|p[áa]gina|hits|total|village inn|vilage inn|data de emiss|qtd\.|apartamento\(s\)|h[óo]spede\(s\)|filtros|apart\.?.*h[óo]spede.*empresa|^global\b)/i.test(
    linha,
  );
}

/**
 * Coluna PAX do relatório: "2/2/1/0/1" significa 2 adultos e 2 crianças
 * (apenas os dois primeiros termos contam como hóspedes no quarto).
 */
export function lerPax(linha: string): { adultos: number; criancas: number } | null {
  const m = linha.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*\d{1,2})*\b/);
  if (!m) return null;
  const adultos = Number(m[1]);
  const criancas = Number(m[2]);
  if (!Number.isFinite(adultos) || !Number.isFinite(criancas)) return null;
  if (adultos + criancas === 0) return null;
  return { adultos, criancas };
}

function pareceNome(linha: string) {
  const limpo = linha.replace(/\(titular\)/i, "").trim();
  return /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'.\s-]{4,}$/.test(limpo) && limpo.split(/\s+/).length >= 2;
}

/**
 * Linha tabular do relatório HITS:
 * `#4716879-83812  200 (3CS)  Flávio Bilatto  EMPRESA  13/09 15/09  2/1/0/0  BASE  AI`
 * Colunas: 1 Global(voucher) | 2 Apartamento | 3 Hóspede | 7 Pax
 */
const RE_LINHA_TABELA =
  /^#?\s*([0-9]{4,}-[0-9]{3,}|[A-Za-z0-9]{4,}-[A-Za-z0-9]+)\s+(\d{3,4})\s*(?:\([^)]*\))?\s+(.+?)\s+(\d{2}\/\d{2})\s+(\d{2}\/\d{2})\s+(\d{1,2}(?:\s*\/\s*\d{1,2})+)/;

export interface LinhaTabela {
  global: string;
  numero: string;
  nome: string;
  adultos: number;
  criancas: number;
}

export function lerLinhaTabela(bruta: string): LinhaTabela | null {
  const m = bruta.replace(/\u00a0/g, " ").trimEnd().match(RE_LINHA_TABELA);
  if (!m) return null;
  const bloco = m[3]!;
  // Nome (3ª coluna) e empresa (4ª coluna) são separados por espaçamento
  // largo ou tabulação; pegamos apenas a primeira parte = nome do hóspede.
  const nome = (bloco.split(/\t+|\s{2,}/)[0] ?? bloco).replace(/[…\s]+$/, "").trim();
  if (!nome) return null;
  const pax = lerPax(m[6]!);
  return {
    global: m[1]!,
    numero: m[2]!,
    nome,
    adultos: pax?.adultos ?? 0,
    criancas: pax?.criancas ?? 0,
  };
}

/** Lê o relatório "Hóspedes na casa" (texto do PDF ou colado) agrupando por apartamento. */
export function lerRelatorioHits(texto: string): ResultadoLeitura {
  const linhas = texto.split(/\r?\n/);
  const mapa = new Map<string, Apartamento>();
  const problemas: ProblemaImportacao[] = [];
  let atual: Apartamento | null = null;

  linhas.forEach((bruta, i) => {
    const linha = bruta.replace(/\s+/g, " ").trim();
    if (!linha || pareceCabecalho(linha)) return;

    const tabela = lerLinhaTabela(bruta);
    if (tabela) {
      const existente = mapa.get(tabela.numero);
      const alvo: Apartamento =
        existente ?? { numero: tabela.numero, global: tabela.global, hospedes: [], situacao: "pendente" };
      if (!existente) mapa.set(tabela.numero, alvo);
      if (!alvo.global) alvo.global = tabela.global;
      if (tabela.adultos + tabela.criancas > 0) {
        alvo.adultos = Math.max(alvo.adultos ?? 0, tabela.adultos);
        alvo.criancas = Math.max(alvo.criancas ?? 0, tabela.criancas);
      }
      adicionarHospede(alvo, tabela.nome);
      atual = alvo;
      return;
    }

    const temApto = /(?:apto|apartamento|uh|quarto)\s*[:.]?\s*\d{3,4}/i.test(linha);
    // Número solto no início da linha (sem barra logo em seguida — ex.: rodapé "338/56/30/57")
    const soNumero = /^\d{3,4}(?!\d|\/)/.test(linha);

    if (temApto || soNumero) {
      const m = linha.match(RE_APTO);
      if (!m) {
        problemas.push({ linha: i + 1, texto: linha, motivo: "Apartamento sem número válido" });
        return;
      }
      const numero = m[1]!;
      const global = m[2];
      const existente = mapa.get(numero);
      let alvo: Apartamento;
      if (existente) {
        alvo = existente;
        if (global && !existente.global) existente.global = global;
      } else {
        alvo = { numero, global, hospedes: [], situacao: "pendente" };
        mapa.set(numero, alvo);
      }
      const pax = lerPax(linha);
      if (pax) {
        alvo.adultos = pax.adultos;
        alvo.criancas = pax.criancas;
      }
      atual = alvo;
      // Nome eventualmente na mesma linha
      const resto = linha.slice((m.index ?? 0) + m[0].length).trim();
      if (resto && pareceNome(resto)) {
        adicionarHospede(alvo, resto);
      }
      return;
    }

    if (pareceNome(linha)) {
      const alvo: Apartamento | null = atual;
      if (!alvo) {
        problemas.push({ linha: i + 1, texto: linha, motivo: "Hóspede sem apartamento acima" });
        return;
      }
      adicionarHospede(alvo, linha);
      return;
    }
  });

  const apartamentos = [...mapa.values()].filter((a) => {
    if (a.hospedes.length === 0) {
      problemas.push({ linha: 0, texto: `Apto ${a.numero}`, motivo: "Apartamento sem hóspedes" });
      return false;
    }
    if (!a.hospedes.some((h) => h.titular)) a.hospedes[0]!.titular = true;
    const pax = (a.adultos ?? 0) + (a.criancas ?? 0);
    while (pax > a.hospedes.length) {
      a.hospedes.push({ nome: `Acompanhante ${a.hospedes.length + 1}`, titular: false });
    }
    return true;
  });

  apartamentos.sort((a, b) => a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
  return { apartamentos, problemas };
}

function adicionarHospede(apto: Apartamento, linha: string) {
  const titular = /\(titular\)/i.test(linha);
  const nome = linha
    .replace(/\(titular\)/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (apto.hospedes.some((h) => h.nome.toLowerCase() === nome.toLowerCase())) return;
  apto.hospedes.push({ nome, titular: titular || apto.hospedes.length === 0 });
}

/**
 * Extrai o texto de um PDF no próprio navegador.
 * O relatório HITS grava os textos coluna por coluna (não linha a linha),
 * então reagrupamos todos os trechos pela posição vertical (Y) e ordenamos
 * pela posição horizontal (X), separando as colunas com espaçamento largo.
 */
export async function textoDoPdf(arquivo: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const buffer = await arquivo.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const partes: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pagina = await doc.getPage(p);
    const conteudo = await pagina.getTextContent();
    type Item = { str: string; x: number; y: number; fim: number };
    const itens: Item[] = (
      conteudo.items as Array<{ str: string; transform: number[]; width?: number }>
    )
      .filter((i) => i.str.trim())
      .map((i) => ({
        str: i.str.trim(),
        x: i.transform[4] ?? 0,
        y: i.transform[5] ?? 0,
        fim: (i.transform[4] ?? 0) + (i.width ?? 0),
      }));

    // Agrupa trechos na mesma linha visual (mesma altura Y, tolerância de 3px)
    const linhas: Item[][] = [];
    for (const item of itens.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const faixa = linhas.find((l) => Math.abs((l[0]?.y ?? 0) - item.y) <= 3);
      if (faixa) faixa.push(item);
      else linhas.push([item]);
    }
    linhas.sort((a, b) => (b[0]?.y ?? 0) - (a[0]?.y ?? 0));

    for (const linha of linhas) {
      linha.sort((a, b) => a.x - b.x);
      let texto = "";
      let fimAnterior: number | null = null;
      for (const item of linha) {
        // Vão horizontal grande = nova coluna da tabela → espaçamento largo
        if (fimAnterior !== null && item.x - fimAnterior > 6) {
          texto += "   ";
        } else if (texto) {
          texto += " ";
        }
        texto += item.str;
        fimAnterior = item.fim;
      }
      if (texto.trim()) partes.push(texto.trim());
    }
  }
  return partes.join("\n");
}
