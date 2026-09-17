import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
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
  if (nuvem.status === "iniciando") return <div className="p-10 text-center">Carregando…</div>;
  if (nuvem.modo === "local") return <>{children}</>;
  if (nuvem.status === "pronto" || nuvem.status === "salvando")
    return permitido ? <>{children}</> : <div className="p-10">Abrindo consulta da equipe…</div>;
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-5">
      <section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <img
            src="/icons/icon-192.png"
            width={52}
            height={52}
            alt="Cenacon"
            className="rounded-xl"
          />
          <div>
            <h1 className="text-xl font-semibold">Eventos Cenacon</h1>
            <p className="text-sm text-muted-foreground">Reservas e rotas da equipe</p>
          </div>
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
            <label className="block space-y-1 text-sm">
              Email
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              Senha
              <Input
                type="password"
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </label>
            <Button className="w-full" disabled={entrando} type="submit">
              {entrando ? "Entrando…" : "Entrar"}
            </Button>
            <p className="text-xs text-muted-foreground">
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
          <p>Conectando e verificando seu acesso…</p>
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

export function BarraNuvem() {
  const nuvem = useNuvem();
  if (nuvem.modo === "local")
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-amber-500/10 px-4 py-2 text-xs print:hidden">
        <span>Prévia local · dados somente neste navegador</span>
        <Button size="sm" variant="outline" onClick={() => void acaoNuvem(usarNuvem)}>
          Conectar equipe ao Supabase
        </Button>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-emerald-500/10 px-4 py-2 text-xs print:hidden">
      <div>
        <span className="font-semibold">
          {nuvem.status === "salvando" ? "Salvando alterações no Supabase…" : "Sincronizado com o Supabase"}
        </span>{" "}
        · {nuvem.papel === "recepcao" ? "Recepção" : "Equipe · somente consulta"} · {nuvem.email}
        {nuvem.atualizado ? (
          <span className="ml-2 text-muted-foreground">
            Atualizado às {new Date(nuvem.atualizado).toLocaleTimeString("pt-BR")}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {temImportacaoLocal() ? (
          <Button
            size="sm"
            variant="outline"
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
          size="sm"
          variant="ghost"
          disabled={nuvem.pendente}
          onClick={() => void acaoNuvem(sair)}
        >
          Sair
        </Button>
      </div>
    </div>
  );
}
