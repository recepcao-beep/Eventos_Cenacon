import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import type { DadosEvento } from "./tipos";
import { supabase } from "./supabase";
import { toast } from "sonner";

type Papel = "recepcao" | "equipe";
/** "reconectando": a internet caiu, mas os últimos dados recebidos continuam na tela. */
type Status =
  "iniciando" | "local" | "login" | "carregando" | "pronto" | "salvando" | "reconectando" | "erro";
interface Nuvem {
  modo: "local" | "nuvem";
  status: Status;
  email: string;
  papel: Papel | null;
  mensagem: string;
  atualizado: string | null;
  pendente: boolean;
  podeLocal: boolean;
}
interface Documento {
  eventos: DadosEvento[];
  imagens: Record<string, string>;
}
interface Linha {
  revisao: number;
  dados: Documento;
  atualizado_em: string;
}
interface Adaptador {
  receber: (eventos: DadosEvento[]) => void;
  limpar: () => void;
  local: () => void;
  eventosLocais: () => DadosEvento[];
  imagensLocais: () => Promise<Record<string, string>>;
  limparImagens: () => void;
}
const inicial: Nuvem = {
  modo: "nuvem",
  status: "iniciando",
  email: "",
  papel: null,
  mensagem: "",
  atualizado: null,
  pendente: false,
  podeLocal: false,
};
let estado = inicial;
const ouvintes = new Set<() => void>();
const atualizar = (parcial: Partial<Nuvem>) => {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((f) => f());
};
export const useNuvem = () =>
  useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => {
        ouvintes.delete(cb);
      };
    },
    () => estado,
    () => inicial,
  );
export const modoNuvem = () => estado.modo === "nuvem";
/** Mesmo aviso em qualquer tela, sem empilhar repetições. */
export const AVISO_EDICAO = "edicao-indisponivel";
export const podeEditar = () =>
  estado.modo === "local" ||
  (estado.papel === "recepcao" &&
    ["pronto", "salvando"].includes(estado.status) &&
    navigator.onLine);
export function exigirEdicao() {
  if (podeEditar()) return;
  const mensagem =
    estado.status === "reconectando" || !navigator.onLine
      ? "Sem internet: a alteração não foi feita. Tente de novo quando a conexão voltar."
      : "Edição indisponível. Confira sua conexão e o acesso da recepção.";
  toast.error(mensagem, { id: AVISO_EDICAO });
  throw new Error(mensagem);
}
let adaptador: Adaptador;
export function configurarNuvem(valor: Adaptador) {
  adaptador = valor;
}
let iniciado = false,
  sessao: Session | null = null,
  epoca = 0,
  revisao = 0,
  carregando = false;
let imagens: Record<string, string> = {};
let pendente: DadosEvento[] | null = null;
type Tentativa = {
  eventos: DadosEvento[];
  operacao: string;
  revisao: number;
  documento?: Documento;
};
let tentativa: Tentativa | null = null;
let envio: Promise<void> | null = null,
  timer: ReturnType<typeof setTimeout> | undefined;
const chaveRascunho = () => `cenacon:pendente:${sessao?.user.id ?? ""}`;
function mensagemErro(error: unknown) {
  const e = error as { message?: string; code?: string };
  if (e.code === "40001" || e.message?.includes("CONFLITO"))
    return "Outro dispositivo alterou os dados. Baixe sua cópia pendente e recarregue a nuvem antes de editar novamente.";
  if (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202")
    return "Falta executar o arquivo 01-configurar-supabase.sql no SQL Editor do projeto.";
  if (e.code === "42501") return "Sua conta não tem permissão para esta operação.";
  return (
    e.message || "Não foi possível conectar ao Supabase. Verifique a internet e tente novamente."
  );
}
/** Queda de internet ou instabilidade do servidor: vale tentar de novo sozinho. */
function passageiro(error: unknown) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const e = error as { message?: string; code?: string };
  return (
    !e.code &&
    /fetch|network|load failed|time.?out|sem conexão|50[234]|gateway/i.test(e.message ?? "")
  );
}
let tentarSozinho = false;
function falhar(error: unknown) {
  tentarSozinho = passageiro(error);
  atualizar({ status: "erro", mensagem: mensagemErro(error) });
}
const INTERVALO = 5000;
/** O acesso muda raramente; não precisa ser conferido a cada consulta. */
const VALIDADE_ACESSO = 60000;
let acessoConferido = 0;

/** Mantém os dados em dia e retoma sozinho o que uma queda de internet interrompeu. */
function acompanhar() {
  if (!modoNuvem() || !sessao || envio || document.visibilityState === "hidden") return;
  if (!navigator.onLine) return;
  if (pendente) {
    // Reenviar é seguro: o banco reconhece a mesma operação e não grava duas vezes.
    if (estado.status === "reconectando" && tentativa) void tentarNovamente().catch(() => {});
    return;
  }
  if (["pronto", "reconectando"].includes(estado.status)) void consultar();
  else if (estado.status === "erro" && tentarSozinho) void consultar(revisao < 0);
}

export function iniciarNuvem() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  const podeLocal =
    import.meta.env.DEV && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const local = podeLocal && localStorage.getItem("cenacon:modo") !== "nuvem";
  atualizar({ podeLocal, modo: local ? "local" : "nuvem", status: local ? "local" : "carregando" });
  if (local) adaptador.local();
  supabase().auth.onAuthStateChange((_evento, nova) => {
    // Fora do callback de Auth para não disputar seu bloqueio de sessão.
    setTimeout(() => {
      if (nova?.user.id === sessao?.user.id && nova) {
        sessao = nova;
        return;
      }
      void assumirSessao(nova);
    }, 0);
  });
  void supabase()
    .auth.getSession()
    .then(({ data, error }) => {
      if (error) {
        if (modoNuvem()) falhar(error);
        return;
      }
      if (data.session?.user.id !== sessao?.user.id || estado.status === "carregando")
        void assumirSessao(data.session);
    });
  window.setInterval(acompanhar, INTERVALO);
  window.addEventListener("focus", acompanhar);
  window.addEventListener("online", acompanhar);
  document.addEventListener("visibilitychange", acompanhar);
  window.addEventListener("pagehide", guardarRascunho);
  window.addEventListener("offline", () => {
    if (modoNuvem() && sessao && !pendente && estado.status === "pronto")
      atualizar({ status: "reconectando" });
  });
  window.addEventListener("beforeunload", (e) => {
    if (pendente) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

async function assumirSessao(nova: Session | null) {
  sessao = nova;
  if (!modoNuvem()) return;
  const atual = ++epoca;
  clearTimeout(timer);
  acessoConferido = 0;
  tentarSozinho = false;
  pendente = null;
  tentativa = null;
  envio = null;
  imagens = {};
  revisao = -1;
  carregando = false;
  adaptador.limpar();
  adaptador.limparImagens();
  atualizar({
    papel: null,
    email: nova?.user.email ?? "",
    status: nova ? "carregando" : "login",
    mensagem: "",
    pendente: false,
    atualizado: null,
  });
  if (!nova) return;
  await consultar(true);
  if (atual !== epoca) return;
  const salvo = sessionStorage.getItem(chaveRascunho());
  if (salvo && estado.papel === "recepcao") {
    try {
      pendente = JSON.parse(salvo).eventos;
      atualizar({ pendente: true });
      falhar(
        new Error(
          "Há alterações pendentes de uma sessão anterior. Baixe a cópia para preservar esses dados e recarregue a nuvem.",
        ),
      );
    } catch {
      sessionStorage.removeItem(chaveRascunho());
    }
  }
}

async function consultar(inicial = false) {
  if (!sessao || carregando || pendente || envio) return;
  const atual = epoca;
  carregando = true;
  try {
    if (inicial || Date.now() - acessoConferido > VALIDADE_ACESSO) {
      const { data: acesso, error: erroAcesso } = await supabase()
        .from("cenacon_acessos")
        .select("papel")
        .eq("usuario_id", sessao.user.id)
        .maybeSingle();
      if (atual !== epoca) return;
      if (erroAcesso) throw erroAcesso;
      if (!acesso || !["recepcao", "equipe"].includes(acesso.papel))
        throw new Error(
          "Seu usuário ainda não foi liberado. Cadastre seu acesso como recepção ou equipe no Supabase.",
        );
      acessoConferido = Date.now();
      if (estado.papel !== acesso.papel) atualizar({ papel: acesso.papel as Papel });
    }
    // Consulta só o número da revisão; o salão inteiro é baixado apenas quando algo mudou.
    let mudou = inicial;
    if (!inicial) {
      const { data, error } = await supabase()
        .from("cenacon_estado")
        .select("revisao")
        .eq("id", 1)
        .single();
      if (atual !== epoca || pendente || envio) return;
      if (error) throw error;
      mudou = (data as Pick<Linha, "revisao">).revisao !== revisao;
    }
    if (mudou) {
      const { data, error } = await supabase()
        .from("cenacon_estado")
        .select("revisao,dados,atualizado_em")
        .eq("id", 1)
        .single();
      if (atual !== epoca || pendente || envio) return;
      if (error) throw error;
      const linha = data as Linha;
      if (!Array.isArray(linha.dados?.eventos))
        throw new Error("O banco retornou dados inválidos.");
      if (JSON.stringify(imagens) !== JSON.stringify(linha.dados.imagens ?? {}))
        adaptador.limparImagens();
      imagens = linha.dados.imagens ?? {};
      revisao = linha.revisao;
      adaptador.receber(linha.dados.eventos);
    }
    atualizar({ status: "pronto", mensagem: "", atualizado: new Date().toISOString() });
  } catch (e) {
    if (atual !== epoca) return;
    // Com o salão já na tela, uma queda não apaga nada: só avisa e tenta de novo.
    if (!inicial && revisao >= 0 && passageiro(e)) atualizar({ status: "reconectando" });
    else falhar(e);
  } finally {
    if (atual === epoca) carregando = false;
  }
}

export async function entrar(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error)
    throw new Error(
      error.message === "Invalid login credentials" ? "Email ou senha incorretos." : error.message,
    );
}
export async function usarNuvem() {
  localStorage.setItem("cenacon:modo", "nuvem");
  atualizar({ modo: "nuvem", status: "carregando" });
  const { data, error } = await supabase().auth.getSession();
  if (error) {
    falhar(error);
    return;
  }
  await assumirSessao(data.session);
}
export async function sair() {
  if (pendente) throw new Error("Baixe sua cópia pendente e recarregue a nuvem antes de sair.");
  const { error } = await supabase().auth.signOut({ scope: "local" });
  if (error) throw error;
  await assumirSessao(null);
}
export async function usarLocal() {
  if (!estado.podeLocal) return;
  if (pendente) throw new Error("Resolva as alterações pendentes antes de voltar ao modo local.");
  ++epoca;
  clearTimeout(timer);
  imagens = {};
  revisao = -1;
  carregando = false;
  atualizar({ modo: "local", status: "local", papel: null, mensagem: "", pendente: false });
  localStorage.setItem("cenacon:modo", "local");
  adaptador.limparImagens();
  adaptador.local();
}

let rascunho: ReturnType<typeof setTimeout> | undefined;
function guardarRascunho() {
  clearTimeout(rascunho);
  rascunho = undefined;
  if (!pendente) return;
  try {
    sessionStorage.setItem(chaveRascunho(), JSON.stringify({ eventos: pendente }));
  } catch {
    /* Mantém o rascunho em memória. */
  }
}

export function enviarAlteracao(eventos: DadosEvento[]) {
  if (!modoNuvem()) return;
  exigirEdicao();
  pendente = eventos;
  // Durante um arrasto chegam dezenas de alterações por segundo; o rascunho é gravado em grupo.
  rascunho ??= setTimeout(guardarRascunho, 250);
  if (!estado.pendente || estado.status !== "salvando")
    atualizar({ pendente: true, status: "salvando", mensagem: "" });
  clearTimeout(timer);
  timer = setTimeout(() => {
    void aguardarSincronizacao().catch(() => {});
  }, 500);
}

async function prepararDocumento(eventos: DadosEvento[]): Promise<Documento> {
  const locais = await adaptador.imagensLocais();
  const referencias = new Set(
    eventos.flatMap((d) => d.elementos.flatMap((e) => (e.imagemId ? [e.imagemId] : []))),
  );
  const mapa: Record<string, string> = {};
  for (const id of referencias) {
    const valor = locais[id];
    if (!valor && imagens[id]) {
      mapa[id] = imagens[id]!;
      continue;
    }
    if (!valor)
      throw new Error(
        "Uma imagem do salão não está disponível neste navegador. Restaure a cópia com imagens antes de importar.",
      );
    const blob = await (await fetch(valor)).blob();
    const hash = [
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())),
    ]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("");
    const nome = `${hash}.${blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png"}`;
    if (nome !== imagens[id]) {
      const { error } = await supabase()
        .storage.from("cenacon-imagens")
        .upload(nome, blob, { contentType: blob.type, upsert: false });
      if (
        error &&
        !["409", "Duplicate"].includes(
          String((error as { statusCode?: string; error?: string }).statusCode),
        ) &&
        !/already exists|duplicate/i.test(error.message)
      )
        throw error;
    }
    mapa[id] = nome;
  }
  return { eventos, imagens: mapa };
}

export async function aguardarSincronizacao(): Promise<void> {
  if (!modoNuvem()) return;
  clearTimeout(timer);
  if (envio) return envio;
  if (!pendente) return;
  if (["erro", "reconectando"].includes(estado.status)) throw new Error(estado.mensagem);
  const atual = epoca;
  envio = (async () => {
    try {
      while (pendente && atual === epoca) {
        tentativa ??= { eventos: pendente, operacao: crypto.randomUUID(), revisao };
        const envioAtual: Tentativa = tentativa;
        envioAtual.documento ??= await prepararDocumento(envioAtual.eventos);
        if (atual !== epoca) return;
        const { data, error } = await supabase().rpc("cenacon_salvar", {
          revisao_esperada: envioAtual.revisao,
          documento: envioAtual.documento,
          operacao: envioAtual.operacao,
        });
        if (atual !== epoca) return;
        if (error) throw error;
        revisao = Number(data);
        imagens = envioAtual.documento.imagens;
        if (pendente === envioAtual.eventos) pendente = null;
        tentativa = null;
      }
      if (atual !== epoca) return;
      sessionStorage.removeItem(chaveRascunho());
      atualizar({
        status: "pronto",
        pendente: false,
        mensagem: "",
        atualizado: new Date().toISOString(),
      });
    } catch (e) {
      if (atual === epoca) {
        if (passageiro(e)) {
          atualizar({
            status: "reconectando",
            mensagem:
              "Sem internet: a alteração está guardada neste aparelho e será enviada quando a conexão voltar.",
          });
          throw new Error(estado.mensagem);
        }
        falhar(e);
      }
      throw e;
    } finally {
      if (atual === epoca) envio = null;
    }
  })();
  return envio;
}

export async function tentarNovamente() {
  if (!sessao) {
    await usarNuvem();
    return;
  }
  if (pendente && tentativa) {
    atualizar({ status: "salvando", mensagem: "" });
    await aguardarSincronizacao();
  } else if (pendente) {
    throw new Error(
      "Baixe a cópia pendente e recarregue a nuvem para revisar as alterações da sessão anterior.",
    );
  } else await consultar(revisao < 0);
}
export async function recarregarNuvem() {
  if (envio) throw new Error("Aguarde o envio terminar.");
  clearTimeout(timer);
  pendente = null;
  tentativa = null;
  sessionStorage.removeItem(chaveRascunho());
  atualizar({ pendente: false, status: "carregando", mensagem: "" });
  await consultar(true);
}
export async function importarDadosLocais() {
  exigirEdicao();
  if (revisao !== 0)
    throw new Error(
      "A nuvem já foi utilizada. A importação inicial não substitui dados existentes.",
    );
  const eventos = adaptador.eventosLocais();
  if (!eventos.length)
    throw new Error(
      "Não há eventos locais neste navegador. Use o navegador em que organizou o salão.",
    );
  adaptador.receber(eventos);
  enviarAlteracao(eventos);
  await aguardarSincronizacao();
}
export function temImportacaoLocal() {
  return revisao === 0 && estado.papel === "recepcao" && adaptador.eventosLocais().length > 0;
}
export async function baixarPendente() {
  const eventos = pendente;
  if (!eventos) return;
  const imgs = await adaptador.imagensLocais();
  for (const d of eventos)
    for (const el of d.elementos)
      if (el.imagemId && !imgs[el.imagemId]) {
        const valor = await obterImagemNuvem(el.imagemId);
        if (valor) imgs[el.imagemId] = valor;
      }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ eventos, imagens: imgs }, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "cenacon-alteracoes-pendentes.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function obterImagemNuvem(id: string): Promise<string | null> {
  const nome = imagens[id];
  if (!nome) return null;
  const { data, error } = await supabase().storage.from("cenacon-imagens").download(nome);
  if (error) throw error;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(data);
  });
}
