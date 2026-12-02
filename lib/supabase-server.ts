import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase-env";
import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Client serveur — Server Components et Route Handlers uniquement.
 *
 * L'import "server-only" est volontaire : si un composant client importe ce
 * fichier par erreur, le build échoue tout de suite avec un message clair,
 * au lieu de laisser fuiter du code serveur dans le navigateur.
 */
export async function supabaseServer() {
  const store = await cookies();

  return createServerClient(
    supabaseUrl!,
    supabaseAnonKey!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Appelé depuis un Server Component : le middleware rafraîchit la session.
          }
        },
      },
    },
  );
}
