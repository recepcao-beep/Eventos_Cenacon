import { createClient, type SupabaseClient } from "@supabase/supabase-js";

interface Database {
  public: {
    Tables: {
      cenacon_acessos: {
        Row: { usuario_id: string; papel: "recepcao" | "equipe"; criado_em: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cenacon_estado: {
        Row: { id: number; revisao: number; dados: unknown; atualizado_em: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      cenacon_salvar: {
        Args: { revisao_esperada: number; documento: unknown; operacao: string };
        Returns: number;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

// Publishable key: identifica o projeto, sem privilégios administrativos.
// O acesso aos dados depende do login e das políticas do banco.
const url = import.meta.env["VITE_SUPABASE_URL"] || "https://zvakkfvzzwsolybhdgyi.supabase.co";
const key =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
  "sb_publishable_U_EVSjYJDAqY4vsnVByo3Q_LmMGiP7C";
let cliente: SupabaseClient<Database> | undefined;
export function supabase() {
  return (cliente ??= createClient<Database>(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  }));
}
