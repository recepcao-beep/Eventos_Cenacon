import { useEffect, useState } from "react";

export const COR_EM_RESERVA = "#facc15";
const PREFIXO = "cenacon:em-reserva:";
const DURACAO = 30000;

/** Seleção temporária por operador; abas da mesma origem compartilham a TV. */
export function publicarMesasEmReserva(eventoId: string, mesaIds: string[]) {
  const chave = PREFIXO + eventoId + ":" + crypto.randomUUID();
  const publicar = () => {
    try {
      localStorage.setItem(chave, JSON.stringify({ mesaIds, expira: Date.now() + DURACAO }));
    } catch { /* O mapa continua utilizável se o armazenamento estiver indisponível. */ }
  };
  if (!mesaIds.length) return;
  publicar();
  const timer = window.setInterval(publicar, 10000);
  const limpar = () => {
    try { localStorage.removeItem(chave); } catch { /* A seleção expira automaticamente. */ }
  };
  window.addEventListener("pagehide", limpar);
  return () => {
    clearInterval(timer);
    window.removeEventListener("pagehide", limpar);
    limpar();
  };
}

export function useMesasEmReserva(eventoId: string | undefined) {
  const [mesas, setMesas] = useState<string[]>([]);
  useEffect(() => {
    const prefixo = PREFIXO + eventoId + ":";
    const atualizar = () => {
      const ids = new Set<string>();
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const chave = localStorage.key(i);
          if (!eventoId || !chave?.startsWith(prefixo)) continue;
          try {
            const valor = JSON.parse(localStorage.getItem(chave) ?? "null");
            if (valor?.expira > Date.now() && Array.isArray(valor.mesaIds)) {
              for (const id of valor.mesaIds) if (typeof id === "string") ids.add(id);
            }
          } catch { /* Ignora uma entrada inválida. */ }
        }
      } catch { /* Armazenamento indisponível. */ }
      setMesas([...ids]);
    };
    atualizar();
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith(prefixo)) atualizar();
    };
    window.addEventListener("storage", onStorage);
    const timer = window.setInterval(atualizar, 5000);
    return () => {
      window.removeEventListener("storage", onStorage);
      clearInterval(timer);
    };
  }, [eventoId]);
  return mesas;
}
