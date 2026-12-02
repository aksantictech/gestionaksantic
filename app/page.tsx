import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { estEntreprise, entreprises } from "@/lib/entreprises";
import Gestion from "@/components/gestion";
import { ImaraLogo } from "@/components/entreprise";
import { AksanticMark } from "@/components/logo";
import { ArrowRight } from "lucide-react";
import type { Profile } from "@/lib/types";

/**
 * Portier de l'application.
 *
 * ⚠️ RÈGLE NEXT.JS : redirect() fonctionne en LANÇANT une exception. Il ne doit
 * JAMAIS se trouver dans un try/catch, sinon le catch avale la redirection et
 * la transforme en « Server Components render error ». On isole donc la partie
 * qui peut échouer (récupération de session et profil) dans une fonction à part,
 * et les redirect() vivent hors de tout catch.
 */

async function chargerSession(): Promise<
  | { etat: "connecte"; profil: Profile }
  | { etat: "anonyme" }
  | { etat: "erreur"; message: string }
> {
  try {
    const supabase = await supabaseServer();

    const { data: { user }, error: errUser } = await supabase.auth.getUser();
    if (errUser || !user) return { etat: "anonyme" };

    const { data: profil, error: errProfil } = await supabase
      .from("profiles").select("*").eq("id", user.id).single<Profile>();

    if (errProfil) return { etat: "erreur", message: errProfil.message };
    if (!profil || !profil.is_active) return { etat: "anonyme" };

    return { etat: "connecte", profil };
  } catch (e) {
    return { etat: "erreur", message: (e as Error).message };
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ entreprise?: string }> }) {
  const r = await chargerSession();

  // Les redirect() sont ICI, hors du try/catch : intouchés, ils font leur office.
  if (r.etat === "anonyme") redirect("/login");

  if (r.etat === "erreur") {
    // Plutôt qu'un 500 opaque, une page lisible qui nomme le problème et pointe
    // vers le diagnostic. app/error.tsx prendrait aussi le relais, mais ceci est
    // plus parlant pour ce cas précis.
    return (
      <main className="flex min-h-screen items-center justify-center bg-ciel-50 p-6">
        <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-carte ring-1 ring-ciel-100">
          <h1 className="text-lg font-bold text-navy-900">Connexion à la base impossible</h1>
          <p className="mt-2 text-sm text-acier">
            Le serveur n'a pas pu lire votre profil. C'est presque toujours une
            variable d'environnement manquante sur l'hébergeur, ou une table
            absente.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-ciel-50 p-3 text-xs text-red-700">{r.message}</pre>
          <div className="mt-5 flex gap-2">
            <a href="/diagnostic" className="flex-1 rounded-lg bg-navy-900 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-navy-700">
              Ouvrir le diagnostic
            </a>
            <a href="/login" className="flex-1 rounded-lg border border-ciel-100 px-4 py-2.5 text-center text-sm text-navy-900 hover:bg-ciel-50">
              Connexion
            </a>
          </div>
        </div>
      </main>
    );
  }

  const { entreprise } = await searchParams;
  if (!estEntreprise(r.profil.entreprise)) {
    return <main className="p-8">La migration multi-entreprises doit être appliquée à la base.</main>;
  }
  const choixPossible = r.profil.super_admin || r.profil.acces_deux;
  if (choixPossible && !estEntreprise(entreprise)) {
    return (
      <main className="flex min-h-screen items-center bg-[#f7f9fc] px-5 py-12 sm:px-8"
        style={{ backgroundImage: "radial-gradient(ellipse at 12% 18%, #dceaf8 0%, transparent 52%), radial-gradient(ellipse at 87% 90%, #e8f4ec 0%, transparent 53%)" }}>
        <div className="mx-auto w-full max-w-3xl">
          <h1 className="text-center font-display text-3xl font-extrabold tracking-tight text-navy-900 sm:text-4xl">
            Choisir une entreprise
          </h1>
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {Object.entries(entreprises).map(([id, fiche]) => (
              <a key={id} href={`/?entreprise=${id}`} aria-label={fiche.nom}
                className="group rounded-3xl border border-white bg-white/90 p-5 shadow-carte transition hover:-translate-y-0.5 hover:shadow-leve focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-acier">
                <div className={`grid h-36 place-items-center rounded-2xl ${id === "imara" ? "bg-[#edf6f1]" : "bg-ciel-50"}`}>
                  {id === "imara" ? <ImaraLogo size={100} /> : <AksanticMark size={98} anime={false} />}
                </div>
                <div className="mt-5 flex items-center justify-between gap-3 px-1 pb-1">
                  <h2 className="font-display text-xl font-bold text-navy-900">{fiche.nom}</h2>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ciel-50 text-acier transition group-hover:bg-navy-900 group-hover:text-white">
                    <ArrowRight size={17} aria-hidden="true" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </main>
    );
  }
  const active = choixPossible && estEntreprise(entreprise) ? entreprise : r.profil.entreprise;
  return <Gestion key={active} profil={r.profil} entreprise={active} />;
}
