import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase-server";
import { estEntreprise, type Entreprise } from "@/lib/entreprises";
import type { Profile } from "@/lib/types";
import { NextResponse } from "next/server";

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

const erreur = (message: string, status = 400) =>
  NextResponse.json({ erreur: message }, { status });

const roles = ["admin", "finance", "membre"];

async function exigeAdmin(entreprise: unknown) {
  if (!estEntreprise(entreprise)) return erreur("Entreprise inconnue.");
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return erreur("Non authentifié", 401);

  const { data: profil } = await supabase
    .from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!profil?.is_active || profil.role !== "admin" ||
      (!profil.super_admin && profil.entreprise !== entreprise)) {
    return erreur("Accès refusé pour cette entreprise.", 403);
  }
  return { profil, entreprise };
}

export async function POST(req: Request) {
  const { email, full_name, poste, role, password, entreprise } = await req.json();
  const garde = await exigeAdmin(entreprise);
  if (garde instanceof Response) return garde;
  if (typeof email !== "string" || !email.trim() || typeof full_name !== "string" || !full_name.trim()) {
    return erreur("Adresse email et nom sont obligatoires.");
  }
  if (typeof password !== "string" || password.length < 10) {
    return erreur("Le mot de passe doit faire au moins 10 caractères.");
  }
  if (!roles.includes(role)) return erreur("Rôle inconnu.");

  const service = admin();
  const { data, error } = await service.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password,
    email_confirm: true,
    user_metadata: { full_name: full_name.trim() },
  });
  if (error) return erreur(error.message);

  // Le profil reste inactif jusqu'à l'affectation effective de l'entreprise.
  const { error: profilError } = await service.from("profiles").update({
    entreprise: garde.entreprise, role, is_active: true,
    poste: typeof poste === "string" ? poste.trim() : "",
  }).eq("id", data.user.id).select("id").single();
  if (profilError) {
    await service.auth.admin.deleteUser(data.user.id);
    return erreur(profilError.message);
  }
  return NextResponse.json({ id: data.user.id });
}

export async function PATCH(req: Request) {
  const { id, is_active, role, password, entreprise, nouvelleEntreprise } = await req.json();
  const garde = await exigeAdmin(entreprise);
  if (garde instanceof Response) return garde;
  if (id === garde.profil.id) return erreur("Modifiez votre mot de passe depuis Mon compte.");
  if (role !== undefined && !roles.includes(role)) return erreur("Rôle inconnu.");
  if (password !== undefined && (typeof password !== "string" || password.length < 10)) {
    return erreur("Mot de passe trop court (10 caractères minimum).");
  }
  if (nouvelleEntreprise !== undefined && (!garde.profil.super_admin || !estEntreprise(nouvelleEntreprise))) {
    return erreur("Le changement d’entreprise est réservé au super administrateur.", 403);
  }

  const service = admin();
  const { data: cible } = await service.from("profiles").select("id")
    .eq("id", id).eq("entreprise", garde.entreprise).eq("super_admin", false).maybeSingle();
  if (!cible) return erreur("Compte introuvable dans cette entreprise.", 404);

  // Une modification d'accès et un changement de mot de passe sont deux actions distinctes.
  const champs: { is_active?: boolean; role?: string; entreprise?: Entreprise } = {};
  if (typeof is_active === "boolean") champs.is_active = is_active;
  if (role) champs.role = role;
  if (nouvelleEntreprise) champs.entreprise = nouvelleEntreprise;
  if (Object.keys(champs).length) {
    const { error } = await service.from("profiles").update(champs)
      .eq("id", id).eq("entreprise", garde.entreprise).eq("super_admin", false).select("id").single();
    if (error) return erreur(error.message);
  } else if (password) {
    const { error } = await service.auth.admin.updateUserById(id, { password });
    if (error) return erreur(error.message);
  }
  return NextResponse.json({ ok: true });
}
