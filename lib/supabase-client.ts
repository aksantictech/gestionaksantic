import { createBrowserClient } from "@supabase/ssr";
import type { Entreprise } from "./entreprises";

function creerClient(entreprise?: Entreprise) {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    entreprise ? { isSingleton: false, global: { headers: { "x-entreprise": entreprise } } } : undefined,
  );
}

let clientActif: { entreprise: Entreprise; client: ReturnType<typeof creerClient> } | undefined;

export function supabaseBrowser(entreprise?: Entreprise) {
  if (!entreprise || typeof window === "undefined") return creerClient(entreprise);
  if (clientActif?.entreprise !== entreprise) {
    clientActif = { entreprise, client: creerClient(entreprise) };
  }
  return clientActif.client;
}
