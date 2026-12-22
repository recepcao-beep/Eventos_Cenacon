import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { toast } from "sonner";
import "@/lib/store";
import {
  baixarPendente,
  importarDadosLocais,
  iniciarNuvem,
  recarregarNuvem,
  sair,
  temImportacaoLocal,
  tentarNovamente,
  usarLocal,
  usarNuvem,
  useNuvem,
  entrar,
} from "@/lib/nuvem";

async function acaoNuvem(acao: () => Promise<unknown>) {
  try {
    await acao();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
  }
}

function Espera({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="grid min-h-dvh place-items-center bg-background text-muted-foreground"
    >
      {children}
    </div>
  );
}

export function AcessoNuvem({ children }: { children: ReactNode }) {
  const nuvem = useNuvem();
  const [email, setEmail] = useState(""),
    [senha, setSenha] = useState(""),
    [entrando, setEntrando] = useState(false);
  const caminho = useRouterState({ select: (s) => s.location.pathname }),
    navigate = useNavigate();
  const permitido = nuvem.papel !== "equipe" || ["/consulta", "/rotas", "/tv"].includes(caminho);
  useEffect(() => {
    iniciarNuvem();
  }, []);
  useEffect(() => {
    if (!permitido) void navigate({ to: "/consulta", replace: true });
  }, [permitido, navigate]);
  if (nuvem.status === "iniciando") return <Espera>Abrindo…</Espera>;
  if (nuvem.modo === "local") return <>{children}</>;
  if (["pronto", "salvando", "reconectando"].includes(nuvem.status))
    return permitido ? <>{children}</> : <Espera>Abrindo a consulta da equipe…</Espera>;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-5">
      <section className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <img
            src="/icons/logo.webp"
            width={72}
            height={72}
            alt=""
            className="mx-auto rounded-2xl"
          />
          <h1 className="mt-4 font-titulo text-4xl leading-tight">Eventos Cenacon</h1>
          <p className="mt-1 text-muted-foreground">Mesas da ceia do Hotel Village Inn</p>
        </div>
        {nuvem.status === "login" ? (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setEntrando(true);
              await acaoNuvem(() => entrar(email, senha));
              setSenha("");
              setEntrando(false);
            }}
          >
            <label className="block space-y-1.5 text-sm">
              E-mail
              <Input
                className="h-12 bg-card"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              Senha
              <Input
                className="h-12 bg-card"
                type="password"
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </label>
            <Button className="h-12 w-full text-base" disabled={entrando} type="submit">
              {entrando ? "Entrando…" : "Entrar"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Use a conta liberada pela administração para recepção ou consulta.
            </p>
          </form>
        ) : nuvem.status === "erro" ? (
          <div className="space-y-3">
            <p
              role="alert"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
            >
              {nuvem.mensagem}
            </p>
            {nuvem.pendente ? (
              <>
                <p className="text-sm">
                  Há alterações ainda não confirmadas na nuvem. Preserve sua cópia antes de
                  recarregar.
                </p>
                <Button variant="outline" onClick={() => void acaoNuvem(baixarPendente)}>
                  Baixar cópia pendente
                </Button>
              </>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void acaoNuvem(tentarNovamente)}>Tentar novamente</Button>
              {nuvem.pendente ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    if (
                      confirm(
                        "Recarregar os dados confirmados na nuvem? As alterações pendentes serão descartadas deste navegador. Baixe a cópia primeiro.",
                      )
                    )
                      void acaoNuvem(recarregarNuvem);
                  }}
                >
                  Recarregar nuvem
                </Button>
              ) : (
                <Button variant="outline" onClick={() => void acaoNuvem(sair)}>
                  Sair da conta
                </Button>
              )}
            </div>
          </div>
        ) : (
          <p role="status" className="text-center text-muted-foreground">
            Conferindo seu acesso…
          </p>
        )}
        {nuvem.podeLocal && !nuvem.pendente ? (
          <Button className="w-full" variant="ghost" onClick={() => void acaoNuvem(usarLocal)}>
            Voltar à prévia local
          </Button>
        ) : null}
      </section>
    </div>
  );
}

/** Bolinha no cabeçalho: diz se está tudo salvo e abre os dados da conta. */
export function SituacaoNuvem() {
  const nuvem = useNuvem();
  const local = nuvem.modo === "local";
  const [cor, texto] = local
    ? ["bg-amber-400", "Só neste navegador"]
    : nuvem.status === "reconectando"
      ? ["bg-amber-400", "Sem internet"]
      : nuvem.status === "salvando"
        ? ["animate-pulse bg-primary", "Salvando…"]
        : ["bg-emerald-400", "Tudo salvo"];
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${texto}. Abrir dados da conta`}
        className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-accent"
      >
        <span className={`size-2.5 rounded-full ${cor}`} />
        <span className="hidden whitespace-nowrap md:inline">{texto}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 text-sm">
        {local ? (
          <>
            <p>Prévia local: os dados ficam somente neste navegador.</p>
            <Button className="w-full" onClick={() => void acaoNuvem(usarNuvem)}>
              Conectar ao Supabase
            </Button>
          </>
        ) : (
          <>
            <div>
              <p className="font-semibold break-all">{nuvem.email}</p>
              <p className="text-muted-foreground">
                {nuvem.papel === "recepcao" ? "Recepção" : "Equipe, somente consulta"}
              </p>
            </div>
            <p className="text-muted-foreground">
              {texto}
              {nuvem.atualizado
                ? `. Última conferência às ${new Date(nuvem.atualizado).toLocaleTimeString("pt-BR")}.`
                : "."}
            </p>
            {temImportacaoLocal() ? (
              <Button
                variant="outline"
                className="h-auto w-full py-2 whitespace-normal"
                disabled={nuvem.pendente}
                onClick={() =>
                  void acaoNuvem(async () => {
                    await importarDadosLocais();
                    toast.success("Salão e reservas locais importados para a nuvem.");
                  })
                }
              >
                Importar dados deste navegador
              </Button>
            ) : null}
            <Button
              variant="outline"
              className="w-full"
              disabled={nuvem.pendente}
              onClick={() => void acaoNuvem(sair)}
            >
              Sair da conta
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Faixa que só aparece quando a internet cai; os dados continuam na tela. */
export function AvisoConexao() {
  const nuvem = useNuvem();
  if (nuvem.status !== "reconectando") return null;
  return (
    <div
      role="status"
      className="bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950 print:hidden"
    >
      {nuvem.pendente
        ? "Sem internet. A última alteração está guardada e será enviada quando a conexão voltar."
        : "Sem internet. Você vê os últimos dados recebidos; a conexão volta sozinha."}
    </div>
  );
}
