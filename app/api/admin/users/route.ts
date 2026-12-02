import { supabaseUrl } from "@/lib/supabase-env";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase-server";
import { estEntreprise, type Entreprise } from "@/lib/entreprises";
import type { Profile } from "@/lib/types";
import { NextResponse } from "next/server";

const serviceRoleKey = process.env.NEXT_PUBLIC_GESTION_SUPABASE_URL
  ? process.env.GESTION_SUPABASE_SERVICE_ROLE_KEY
  : process.env.SUPABASE_SERVICE_ROLE_KEY;

const admin = () => createClient(
  supabaseUrl!,
  serviceRoleKey!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const erreur = (message: string, status = 400) => NextResponse.json({ erreur: message }, { status });
const roles = ["admin", "finance", "membre"];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

async function exigeAdmin(entreprise: unknown) {
  if (!estEntreprise(entreprise)) return erreur("Entreprise inconnue.");
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return erreur("Non authentifié", 401);

  const { data: profil } = await supabase
    .from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!profil?.is_active || profil.role !== "admin" ||
      (!profil.super_admin && !profil.acces_deux && profil.entreprise !== entreprise)) {
    return erreur("Accès refusé pour cette entreprise.", 403);
  }
  return { profil, entreprise };
}

function identite(body: Record<string, unknown>) {
  const champs = ["email", "full_name", "poste", "telephone"] as const;
  const valeurs = champs.map((champ) => typeof body[champ] === "string" ? body[champ].trim() : "");
  const [email, full_name, poste, telephone] = valeurs;
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254 || !full_name ||
      full_name.length > 120 || poste.length > 120 || telephone.length > 40) return null;
  return { email: email.toLowerCase(), full_name, poste, telephone };
}

async function corps(req: Request) {
  const data: unknown = await req.json().catch(() => null);
  return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
}

export async function POST(req: Request) {
  const body = await corps(req);
  if (!body) return erreur("Requête invalide.");
  const garde = await exigeAdmin(body.entreprise);
  if (garde instanceof Response) return garde;
  const valeurs = identite(body);
  if (!valeurs) return erreur("Vérifiez l’adresse email et les données du profil.");
  const { email, full_name, poste, telephone } = valeurs;
  const { password, role } = body;
  if (typeof password !== "string" || password.length < 10) return erreur("Mot de passe trop court (10 caractères minimum).");
  if (typeof role !== "string" || !roles.includes(role)) return erreur("Rôle inconnu.");

  const service = admin();
  const { data, error } = await service.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name },
  });
  if (error) return erreur(error.message);

  const { error: profilError } = await service.from("profiles").update({
    entreprise: garde.entreprise, role, is_active: true, poste, telephone: telephone || null,
  }).eq("id", data.user.id).select("id").single();
  if (profilError) {
    await service.auth.admin.deleteUser(data.user.id);
    return erreur(profilError.message);
  }
  return NextResponse.json({ id: data.user.id });
}

async function cibleAutorisee(body: Record<string, unknown>) {
  const garde = await exigeAdmin(body.entreprise);
  if (garde instanceof Response) return garde;
  const { id } = body;
  if (typeof id !== "string" || !uuid.test(id)) return erreur("Identifiant invalide.");
  if (id === garde.profil.id) return erreur("Votre profil est accessible depuis Mon compte.", 403);

  const service = admin();
  const { data: cible, error } = await service.from("profiles").select("*").eq("id", id).maybeSingle<Profile>();
  if (error) return erreur("La lecture du compte a échoué.", 500);
  if (!cible || cible.super_admin || (!cible.acces_deux && cible.entreprise !== garde.entreprise)) {
    return erreur("Compte introuvable dans cette entreprise.", 404);
  }
  if (cible.acces_deux && !garde.profil.super_admin) {
    return erreur("Ce compte est géré par le super administrateur.", 403);
  }

  return { garde, cible, service };
}

export async function PATCH(req: Request) {
  const body = await corps(req);
  if (!body) return erreur("Requête invalide.");
  const acces = await cibleAutorisee(body);
  if (acces instanceof Response) return acces;
  const { garde, cible, service } = acces;

  if (body.action === "identite") {
    const valeurs = identite(body);
    if (!valeurs) return erreur("Vérifiez l’adresse email et les données du profil.");
    const { email, ...user_metadata } = valeurs;
    const { error } = await service.auth.admin.updateUserById(cible.id, {
      user_metadata, ...(email !== cible.email ? { email, email_confirm: true } : {}),
    });
    return error ? erreur(error.message) : NextResponse.json({ ok: true });
  }
  if (body.action === "mot_de_passe") {
    const { password } = body;
    if (typeof password !== "string" || password.length < 10) return erreur("Mot de passe trop court (10 caractères minimum).");
    const { error } = await service.auth.admin.updateUserById(cible.id, { password });
    return error ? erreur(error.message) : NextResponse.json({ ok: true });
  }

  let modification: Partial<Profile>;
  switch (body.action) {
    case "role":
      if (typeof body.role !== "string" || !roles.includes(body.role)) return erreur("Rôle inconnu.");
      modification = { role: body.role as Profile["role"] };
      break;
    case "entreprise": {
      if (!garde.profil.super_admin) return erreur("Affectation réservée au super administrateur.", 403);
      const choix = body.affectation;
      if (choix !== "les_deux" && !estEntreprise(choix)) return erreur("Affectation inconnue.");
      const entreprise: Entreprise = choix === "les_deux" ? cible.entreprise : choix;
      modification = { entreprise, acces_deux: choix === "les_deux" };
      break;
    }
    case "archiver":
      modification = { archive_le: cible.archive_le ?? new Date().toISOString(), is_active: false };
      break;
    case "restaurer":
      modification = { archive_le: null, is_active: true };
      break;
    default:
      return erreur("Action inconnue.");
  }

  const { data, error } = await service.from("profiles").update(modification)
    .eq("id", cible.id).eq("super_admin", false)
    .eq("entreprise", cible.entreprise).eq("acces_deux", cible.acces_deux)
    .select("id").maybeSingle();
  if (error) return erreur(error.message);
  return data ? NextResponse.json({ ok: true }) : erreur("Le compte a changé. Rechargez la liste.", 409);
}

export async function DELETE(req: Request) {
  const body = await corps(req);
  if (!body) return erreur("Requête invalide.");
  const acces = await cibleAutorisee(body);
  if (acces instanceof Response) return acces;
  const { cible, service } = acces;
  const { error } = await service.auth.admin.deleteUser(cible.id);
  if (error) return erreur("La suppression du compte a échoué. Vous pouvez l’archiver pour couper son accès.", 409);
  return NextResponse.json({ ok: true });
}
