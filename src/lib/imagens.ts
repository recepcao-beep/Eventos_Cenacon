import { useEffect, useState } from "react";
import { modoNuvem, obterImagemNuvem } from "./nuvem";

/**
 * Banco local das imagens PNG enviadas para o mapa.
 * As imagens ficam no IndexedDB (o armazenamento comum do navegador é pequeno
 * demais) e o mapa guarda apenas o identificador de cada uma.
 */

const BANCO = "ceia-village-inn-imagens";
const LOJA = "imagens";
const LADO_MAXIMO = 1600;

let conexao: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("sem IndexedDB"));
  if (!conexao) {
    conexao = new Promise((resolve, reject) => {
      const req = indexedDB.open(BANCO, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(LOJA)) req.result.createObjectStore(LOJA);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return conexao;
}

function transacao<T>(modo: IDBTransactionMode, fn: (loja: IDBObjectStore) => IDBRequest<T>) {
  return abrir().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(LOJA, modo);
        const req = fn(tx.objectStore(LOJA));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

const cache = new Map<string, string>();
const ouvintes = new Set<() => void>();
const carregando = new Set<string>();
let geracao = 0;
export function limparCacheImagens() { geracao++; cache.clear(); carregando.clear(); avisar(); }

function avisar() {
  for (const l of ouvintes) l();
}

export function obterEmCache(id: string): string | null {
  return cache.get(id) ?? null;
}

export async function obterImagem(id: string): Promise<string | null> {
  const inicio = geracao;
  const guardada = cache.get(id);
  if (guardada) return guardada;
  try {
    const remoto = modoNuvem() ? await obterImagemNuvem(id) : null;
    const valor = remoto ?? await transacao<string | undefined>("readonly", (l) => l.get(id));
    if (typeof valor === "string") {
      if (inicio !== geracao) return null;
      cache.set(id, valor);
      avisar();
      return valor;
    }
  } catch {
    /* ignora */
  }
  return null;
}

export async function gravarImagem(id: string, dataUrl: string) {
  cache.set(id, dataUrl);
  avisar();
  try {
    await transacao("readwrite", (l) => l.put(dataUrl, id));
  } catch {
    /* ignora */
  }
}

export async function listarImagens(): Promise<Record<string, string>> {
  try {
    const chaves = await transacao<IDBValidKey[]>("readonly", (l) => l.getAllKeys());
    const valores = await transacao<string[]>("readonly", (l) => l.getAll());
    const saida: Record<string, string> = {};
    chaves.forEach((k, i) => {
      const v = valores[i];
      if (typeof k === "string" && typeof v === "string") saida[k] = v;
    });
    return saida;
  } catch {
    return {};
  }
}

export async function restaurarImagens(mapa: Record<string, string>) {
  for (const [id, valor] of Object.entries(mapa ?? {})) {
    if (typeof valor === "string") await gravarImagem(id, valor);
  }
}

/** Lê o arquivo enviado, reduz o tamanho quando necessário e grava no banco. */
export async function enviarImagem(
  arquivo: File,
): Promise<{ id: string; largura: number; altura: number }> {
  const bruto = await new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(arquivo);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("imagem inválida"));
    el.src = bruto;
  });

  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
  let dataUrl = bruto;
  let largura = img.width;
  let altura = img.height;

  if (escala < 1) {
    largura = Math.round(img.width * escala);
    altura = Math.round(img.height * escala);
    const tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = altura;
    const ctx = tela.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, largura, altura);
      dataUrl = tela.toDataURL("image/png");
    }
  }

  const id = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await gravarImagem(id, dataUrl);
  return { id, largura, altura };
}

/** Fonte da imagem para uso no mapa; carrega do banco na primeira vez. */
export function useImagem(id: string | null | undefined): string | null {
  const [, forcar] = useState(0);
  const versaoCache = geracao;

  useEffect(() => {
    const cb = () => forcar((n) => n + 1);
    ouvintes.add(cb);
    return () => {
      ouvintes.delete(cb);
    };
  }, []);

  useEffect(() => {
    if (!id || cache.has(id) || carregando.has(id)) return;
    carregando.add(id);
    void obterImagem(id).finally(() => carregando.delete(id));
  }, [id, versaoCache]);

  return id ? (cache.get(id) ?? null) : null;
}
