import { useSyncExternalStore } from "react";

const VAZIO: string[] = [];
let selecao: string[] = VAZIO;
const ouvintes = new Set<() => void>();

function notificar() {
  for (const l of ouvintes) l();
}

export function definirSelecao(numeros: string[]) {
  selecao = numeros;
  notificar();
}

export function alternarSelecao(numero: string) {
  selecao = selecao.includes(numero)
    ? selecao.filter((n) => n !== numero)
    : [...selecao, numero];
  notificar();
}

export function useSelecao(): string[] {
  return useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    () => selecao,
    () => VAZIO,
  );
}
