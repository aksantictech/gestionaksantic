"use client";

import { devises } from "@/lib/types";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard, Users, FileText, Wallet, UserCog, ScrollText, Boxes,
  Settings, ShieldCheck, Plus, Search, X, Trash2, Pencil, Check, LogOut,
  ArrowDownRight, ArrowUpRight, AlertTriangle, Building2, Mail, PieChart, ExternalLink,
  Printer, History, Ban, Filter, ChevronRight, Target,
} from "lucide-react";
import { EntrepriseContexte, ImaraLogo, useEntreprise } from "./entreprise";
import { entreprises, type Entreprise } from "@/lib/entreprises";
import { supabaseBrowser } from "@/lib/supabase-client";
import {
  toCdf, fmt, dateFr, today, totalFacture, payeCdf, resteCdf, etatFacture,
  depenseSortieCdf, depenseSortieCaisse,
} from "@/lib/money";
import type { EtatCode } from "@/lib/money";
import type {
  Profile, Client, Facture, Paiement, Depense, Employe, Contrat, Projet,
  Responsable, Devise, Role, HistoriqueFacture,
} from "@/lib/types";
import type { Data, P } from "./shared";
import { Tag, Btn, Input, Select, Field, Modal, Empty, Money, inputCls, champCls } from "./ui";
import { FacturePapier } from "./facture-papier";
import { SignatureCachet } from "./signature-cachet";
import { chargerMarques, reserveAuxDocumentsReels, type Marques } from "@/lib/marques-documents";
import { CoordonneesBancaires } from "./banque";
import { telechargerDocument, type CompteBancaire, type Proforma } from "@/lib/documents-commerciaux";
import { AksanticLogo, AksanticMark } from "./logo";
import { FondClair } from "./fond";
import { Fichier } from "./fichier";
import { Lettres } from "./lettres";
import { Synthese } from "./synthese";
import { BudgetVue } from "./budget";

const CATEGORIES = [
  "Loyer", "Internet & télécom", "Transport", "Matériel", "Licences & abonnements",
  "Honoraires", "Frais bancaires", "Salaires", "Fournitures", "Autre",
];
const COMPTES = ["Banque USD", "Banque CDF", "Caisse", "Mobile money"];

/* ======================================================================== APP */

export default function Gestion({ profil, entreprise }: { profil: Profile; entreprise: Entreprise }) {
  return <EntrepriseContexte.Provider value={entreprise}><EspaceGestion profil={profil} /></EntrepriseContexte.Provider>;
}

function EspaceGestion({ profil: profilInitial }: { profil: Profile }) {
  const entreprise = useEntreprise();
  const supabase = useMemo(() => supabaseBrowser(entreprise), [entreprise]);
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const profil = d?.profiles.find((p) => p.id === profilInitial.id) ?? profilInitial;
  // Un membre n'a pas accès à Synthèse : sa page d'accueil est l'activité.
  const [vue, setVue] = useState(
    profil.role === "admin" || profil.role === "finance" ? "synthese" : "clients",
  );
  const [err, setErr] = useState("");
  const [parametresOuverts, setParametresOuverts] = useState(false);

  const peutEcrire = profil.role === "admin" || profil.role === "finance";
  // Le même prédicat que can_see_money() côté base : un membre ne voit RIEN de
  // financier. C'est la RLS qui protège vraiment ; ceci ne fait que cacher ce
  // qu'il ne pourrait de toute façon pas charger.
  const peutVoirArgent = peutEcrire;

  const charger = useCallback(async () => {
    const [cl, fa, pa, de, em, co, pr, le, hi, bu, pf, tx, pro, banque, eur] = await Promise.all([
      supabase.from("clients").select("*").order("denomination"),
      supabase.from("factures").select("*").order("date", { ascending: false }),
      supabase.from("paiements").select("*"),
      supabase.from("depenses").select("*").order("date", { ascending: false }),
      supabase.from("employes").select("*").order("matricule"),
      supabase.from("contrats").select("*").order("date_debut", { ascending: false }),
      supabase.from("projets").select("*").order("nom"),
      supabase.from("lettres").select("*").order("date_lettre", { ascending: false }),
      supabase.from("facture_historique").select("*").order("at", { ascending: false }).limit(500),
      supabase.from("budgets").select("*").order("annee", { ascending: false }),
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("parametres").select("valeur").eq("cle", "taux_usd_cdf").maybeSingle(),
      supabase.from("proformas").select("*").order("date", { ascending: false }).order("numero", { ascending: false }),
      supabase.from("parametres").select("valeur").eq("cle", "banque").maybeSingle(),
      supabase.from("parametres").select("valeur").eq("cle", "taux_eur_cdf").maybeSingle(),
    ]);

    // Un écran vide sans explication, c'est le pire des deux mondes : on croit
    // qu'il n'y a pas de données alors que la requête a échoué. On le dit.
    const rate = [
      ["clients", cl], ["factures", fa], ["paiements", pa], ["dépenses", de],
      ["équipe", em], ["contrats", co], ["projets", pr], ["lettres", le], ["proformas", pro], ["coordonnées bancaires", banque],
    ].filter(([, r]) => (r as { error: unknown }).error);

    if (rate.length) {
      const manquant = rate.some(([, r]) =>
        String((r as { error: { message?: string } }).error?.message ?? "").includes("does not exist"));
      setErr(
        `Impossible de charger : ${rate.map(([n]) => n).join(", ")}.` +
        (manquant ? " Une table manque : exécutez supabase/migration-002.sql dans Supabase." : ""),
      );
    }

    setD({
      proformas: pro.data ?? [],
      comptesBancaires: Array.isArray(banque.data?.valeur) ? banque.data.valeur as CompteBancaire[] : [],
      clients: cl.data ?? [], factures: fa.data ?? [], paiements: pa.data ?? [],
      depenses: de.data ?? [], employes: em.data ?? [], contrats: co.data ?? [],
      projets: pr.data ?? [], lettres: le.data ?? [], historique: hi.data ?? [],
      profiles: pf.data ?? [], budgets: bu.data ?? [], taux: Number(tx.data?.valeur ?? 2900), tauxEur: Number(eur.data?.valeur ?? 0),
    });
  }, [supabase]);

  useEffect(() => { charger(); }, [charger]);

  /** Toute écriture passe par ici : une erreur RLS doit se voir, pas se taire. */
  const ecrire = async (op: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await op;
    if (error) { setErr(error.message); return false; }
    setErr("");
    await charger();
    return true;
  };

  if (!d) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5">
        {entreprise === "imara" ? <ImaraLogo size={84} /> : <AksanticMark size={84} />}
        <p className="font-display text-[11px] font-bold uppercase tracking-[0.25em] text-acier">
          Chargement du registre
        </p>
      </div>
    );
  }

  // Deux menus. Le membre ne voit que l'activité commerciale ; jamais l'argent,
  // jamais les paramètres. Ce filtrage est cosmétique — la vraie barrière est la
  // RLS — mais montrer un onglet qui renverrait des données vides serait pire.
  const menuFinancier = [
    { id: "synthese", label: "Synthèse", icon: PieChart },
    { id: "budget", label: "Budget", icon: Target },
    { id: "registre", label: "Registre", icon: LayoutDashboard },
    { id: "factures", label: "Factures", icon: FileText },
    { id: "proformas", label: "Proformas", icon: FileText },
  ];
  const menuCommun = [
    { id: "lettres", label: "Lettres", icon: Mail },
    { id: "clients", label: "Clients", icon: Users },
    { id: "contrats", label: "Contrats", icon: ScrollText },
    { id: "projets", label: "Projets", icon: Boxes },
    // Dépenses est ouvert à TOUS : un membre y saisit et voit les siennes,
    // finance/admin voient tout. La RLS fait le tri.
    { id: "depenses", label: "Dépenses", icon: Wallet },
  ];
  const nav = [
    ...(peutVoirArgent ? menuFinancier : []),
    ...menuCommun,
  ];
  const sousMenus = [
    { id: "equipe", label: "Équipe", icon: UserCog },
    ...(profil.role === "admin" ? [{ id: "utilisateurs", label: "Utilisateurs", icon: Users }] : []),
    ...(peutVoirArgent ? [{
      id: "parametres", label: profil.role === "admin" ? "Admin" : "Entreprise et taux", icon: ShieldCheck,
    }] : []),
    ...(peutVoirArgent ? [{ id: "banque", label: "Coordonnées bancaires", icon: Wallet }] : []),
    ...(profil.super_admin ? [{ id: "signature_cachet", label: "Signature et cachet", icon: ShieldCheck }] : []),
    { id: "compte", label: "Mon compte", icon: Settings },
  ];
  const dansParametres = sousMenus.some((item) => item.id === vue);

  const props = { d, profil, peutEcrire, peutVoirArgent, ecrire, supabase, charger };

  return (
    <div className="min-h-screen">
      <FondClair />
      <div className="mx-auto flex min-h-screen max-w-[1400px] flex-col bg-white/40 lg:flex-row">
        {/* La barre latérale porte la marque : navy, comme le logo. Le contenu
            reste clair — on y passe la journée, il doit rester lisible. */}
        <aside className="relative z-10 flex shrink-0 flex-col bg-navy-900 lg:min-h-screen lg:w-60">
          <div className="px-5 py-6">
            {entreprise === "imara" ? <ImaraLogo size={64} /> : <AksanticLogo size={34} clair />}
            {(profil.super_admin || profil.acces_deux) && <a className="mt-3 block text-xs text-ciel-200 underline" href="/">
              Changer d’entreprise
            </a>}
          </div>

          <nav aria-label="Navigation principale" className="flex flex-col gap-1 px-3 pb-3">
            <div className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {nav.map((n) => {
              const actif = vue === n.id;
              return (
                <button
                  key={n.id} onClick={() => setVue(n.id)}
                  aria-current={actif ? "page" : undefined}
                  className={`relative flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                    actif ? "bg-white/10 font-semibold text-white" : "text-ciel-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {/* L'orchidée ne décore pas : elle désigne. */}
                  {actif && (
                    <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-orchidee lg:-left-3" />
                  )}
                  <n.icon size={16} className={actif ? "text-orchidee" : ""} />
                  {n.label}
                </button>
              );
            })}
              <button type="button" aria-expanded={parametresOuverts} aria-controls="navigation-parametres"
                onClick={() => setParametresOuverts(!parametresOuverts)}
                className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${dansParametres ? "bg-white/10 font-semibold text-white" : "text-ciel-300 hover:bg-white/5 hover:text-white"}`}>
                <Settings size={16} aria-hidden="true" />
                Paramètres
                <span aria-hidden="true" className="ml-auto">{parametresOuverts ? "−" : "+"}</span>
              </button>
            </div>
            <div id="navigation-parametres" hidden={!parametresOuverts}
              className="ml-3 border-l border-white/15 pl-2">
              <div className="flex flex-wrap gap-1 lg:flex-col">
                {sousMenus.map(({ id, label, icon: Icon }) => (
                  <button type="button" key={id} onClick={() => setVue(id)}
                    aria-current={vue === id ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${vue === id ? "bg-white/10 font-semibold text-white" : "text-ciel-300 hover:bg-white/5 hover:text-white"}`}>
                    <Icon size={15} aria-hidden="true" /> {label}
                  </button>
                ))}
              </div>
            </div>
          </nav>

          <div className="mt-auto border-t border-white/10 px-5 py-4">
            <p className="truncate text-sm font-medium text-white">{profil.full_name}</p>
            <p className="truncate text-xs text-ciel-300">{profil.email}</p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ciel-200">
                {profil.super_admin ? "Super admin" : profil.role}
              </span>
              <button
                onClick={async () => { await supabase.auth.signOut(); router.push("/login"); router.refresh(); }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-ciel-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LogOut size={13} /> Quitter
              </button>
            </div>
          </div>
        </aside>

        <main className="relative z-10 min-w-0 flex-1 px-5 py-7 lg:px-9 lg:py-9">
          {err && (
            <div className="mb-4 flex items-start gap-2 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <p>{err}</p>
                <p className="mt-1 text-xs text-red-600">
                  Si le message parle de « policy », c'est que votre rôle n'autorise pas cette action.
                </p>
              </div>
            </div>
          )}

          {peutVoirArgent && vue === "synthese" && <Synthese {...props} />}
          {peutVoirArgent && vue === "budget" && <BudgetVue {...props} />}
          {peutVoirArgent && vue === "registre" && <Registre {...props} aller={setVue} />}
          {peutVoirArgent && vue === "factures" && <Factures {...props} />}
          {peutVoirArgent && vue === "proformas" && <Proformas {...props} />}
          {peutVoirArgent && vue === "banque" && <CoordonneesBancaires
            comptes={d.comptesBancaires} modifiable={profil.role === "admin"}
            enregistrer={(valeur) => ecrire(supabase.from("parametres").upsert(
              { entreprise, cle: "banque", valeur }, { onConflict: "entreprise,cle" },
            ))} />}
          {vue === "clients" && <Clients {...props} />}
          {vue === "depenses" && <Depenses {...props} />}
          {vue === "contrats" && <Contrats {...props} />}
          {vue === "lettres" && <Lettres {...props} />}
          {vue === "equipe" && <Equipe {...props} />}
          {vue === "projets" && <Projets {...props} />}
          {peutVoirArgent && vue === "parametres" && <Parametres {...props} />}
          {profil.super_admin && vue === "signature_cachet" && <SignatureCachet entreprise={entreprise} />}
          {vue === "compte" && <MonCompte {...props} />}
          {profil.role === "admin" && vue === "utilisateurs" && <Admin {...props} />}
        </main>
      </div>
    </div>
  );
}

const Titre = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h1 className="font-display text-2xl font-extrabold tracking-tight">{children}</h1>
    {action}
  </div>
);

/* =================================================================== REGISTRE */

function Registre({ d, aller }: P & { aller: (v: string) => void }) {
  const SOCIETE = entreprises[useEntreprise()];
  const paiementsDe = (id: string) => d.paiements.filter((p) => p.facture_id === id);
  const nomClient = (id: string | null) => d.clients.find((c) => c.id === id)?.denomination ?? "Interne";

  const k = useMemo(() => {
    const emises = d.factures.filter((f) => f.statut === "emise");
    const encaisse = emises.reduce((s, f) => s + payeCdf(paiementsDe(f.id)), 0);
    const attente = emises.reduce((s, f) => s + Math.max(0, resteCdf(f, paiementsDe(f.id))), 0);
    const retard = emises
      .filter((f) => etatFacture(f, paiementsDe(f.id)).tone === "late")
      .reduce((s, f) => s + Math.max(0, resteCdf(f, paiementsDe(f.id))), 0);
    const sorties = d.depenses.reduce((s, x) => s + depenseSortieCdf(x), 0);
    return { encaisse, attente, retard, solde: encaisse - sorties };
  }, [d]);

  const evenements = useMemo(() => {
    const ev: { date: string; sens: "in" | "out" | "flat"; titre: string; sous: string; cdf: number | null; pose?: boolean }[] = [];
    d.factures.forEach((f) => {
      if (f.statut === "emise")
        ev.push({ date: f.date, sens: "in", titre: `Facture ${f.numero}`, sous: nomClient(f.client_id),
          cdf: toCdf(totalFacture(f), f.devise, f.taux), pose: true });
      paiementsDe(f.id).forEach((p) =>
        ev.push({ date: p.date, sens: "in", titre: `Encaissement · ${f.numero}`, sous: nomClient(f.client_id),
          cdf: toCdf(p.montant, p.devise, p.taux) }));
    });
    // Le fil montre TOUTES les dépenses, y compris celles avancées non encore
    // remboursées (cdf = 0). Elles ont bien eu lieu : les masquer donnerait
    // l'impression qu'on n'a rien dépensé. Seul le SOLDE ignore les dettes.
    d.depenses.forEach((x) =>
      ev.push({ date: x.date, sens: "out", titre: x.description || x.categorie, sous: `${x.categorie} · ${x.compte}`,
        cdf: depenseSortieCdf(x) }));
    d.contrats.forEach((c) =>
      ev.push({ date: c.date_debut, sens: "flat", titre: `Contrat ${c.reference}`, sous: nomClient(c.client_id), cdf: null }));
    return ev.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  }, [d]);

  const alertes = useMemo(() => {
    const a: { t: string; s: string; cdf: number | null }[] = [];
    d.factures.filter((f) => etatFacture(f, paiementsDe(f.id)).tone === "late").forEach((f) =>
      a.push({ t: `Facture ${f.numero} échue`, s: nomClient(f.client_id), cdf: resteCdf(f, paiementsDe(f.id)) }));
    const dans45 = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
    d.contrats.filter((c) => c.statut === "actif" && c.date_fin && c.date_fin <= dans45).forEach((c) =>
      a.push({ t: `Contrat ${c.reference} arrive à terme`, s: dateFr(c.date_fin), cdf: null }));
    return a;
  }, [d]);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Registre</h1>
        <p className="mt-1 text-sm text-acier">
          {SOCIETE.denomination} · Converti en francs congolais au taux de la date d'opération.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-ciel-100 shadow-carte ring-1 ring-ciel-100 lg:grid-cols-4">
        {[
          { l: "Encaissé", v: k.encaisse, c: "text-emerald-600" },
          { l: "En attente", v: k.attente, c: "text-amber-600" },
          { l: "Dont en retard", v: k.retard, c: k.retard > 0 ? "text-red-600" : "text-acier" },
          { l: "Solde", v: k.solde, c: k.solde >= 0 ? "text-navy-900" : "text-red-600" },
        ].map((x) => (
          <div key={x.l} className="bg-white px-4 py-5">
            <p className="text-xs uppercase tracking-wide text-acier">{x.l}</p>
            <p className="mt-2"><Money cdf={x.v} size="xl" tone={x.c} /></p>
          </div>
        ))}
      </section>

      {alertes.length > 0 && (
        <section className="overflow-hidden rounded-lg bg-white ring-1 ring-amber-200">
          <h2 className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <AlertTriangle size={15} /> À traiter ({alertes.length})
          </h2>
          <ul className="divide-y divide-ciel-100">
            {alertes.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm">{a.t}</p>
                  <p className="truncate text-xs text-acier">{a.s}</p>
                </div>
                {a.cdf !== null && <Money cdf={a.cdf} size="sm" tone="text-red-600" />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-acier">Mouvements</h2>
        {evenements.length === 0 ? (
          <Empty icon={LayoutDashboard} titre="Rien encore. Créez un client, puis une facture."
            action={<Btn variant="primary" onClick={() => aller("clients")}><Plus size={15} /> Ajouter un client</Btn>} />
        ) : (
          <ol className="overflow-hidden rounded-xl bg-white shadow-carte ring-1 ring-ciel-100">
            {evenements.map((e, i) => (
              <li key={i} className="flex items-center gap-3 border-b border-ciel-100 px-4 py-3 last:border-0">
                <span className="w-24 shrink-0 font-mono text-xs text-acier">{dateFr(e.date)}</span>
                <span className="shrink-0">
                  {e.sens === "in" && <ArrowDownRight size={14} className={e.pose ? "text-ciel-300" : "text-emerald-600"} />}
                  {e.sens === "out" && <ArrowUpRight size={14} className="text-red-500" />}
                  {e.sens === "flat" && <ScrollText size={14} className="text-ciel-300" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{e.titre}</p>
                  <p className="truncate text-xs text-acier">{e.sous}</p>
                </div>
                {e.cdf !== null && (
                  <Money cdf={e.cdf} size="sm"
                    tone={e.sens === "out" ? "text-red-600" : e.pose ? "text-acier" : "text-emerald-600"} />
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/* =================================================================== FACTURES */

function DeviseNouveauDocument({ valeur, choisir }: { valeur: Devise; choisir: (devise: Devise) => void }) {
  return <div className="w-full sm:w-56">
    <Field label="Devise du nouveau document">
      <Select aria-label="Devise du nouveau document" value={valeur}
        onChange={(e) => choisir(e.target.value as Devise)}>
        {devises.map(({code, libelle}) => <option key={code} value={code}>{libelle}</option>)}
      </Select>
    </Field>
  </div>;
}

function Factures({ d, peutEcrire, ecrire, supabase, charger }: P) {
  const entreprise = useEntreprise();
  const telechargerDemo = async (f: Facture) => {
    const { data, error } = await supabase.storage.from("documents")
      .createSignedUrl(`${entreprise}/factures-def/${f.id}/demonstration.pdf`, 120,
        { download: `${f.numero.replaceAll("/", "-")}.pdf` });
    if (error) {
      setErreurPdf("Le PDF de démonstration est indisponible.");
      return;
    }
    setErreurPdf("");
    window.location.assign(data.signedUrl);
  };
  const [erreurPdf, setErreurPdf] = useState("");
  const [deviseNouvelle, setDeviseNouvelle] = useState<Devise>("CDF");
  const [edit, setEdit] = useState<Facture | null>(null);
  const [payer, setPayer] = useState<Facture | null>(null);
  const [imprimer, setImprimer] = useState<Facture | null>(null);
  const [fiscalId, setFiscalId] = useState<string | null>(null);
  const fiscale = d.factures.find((f) => f.id === fiscalId);
  const [histo, setHisto] = useState<Facture | null>(null);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<"tous" | EtatCode>("tous");

  const paiementsDe = (id: string) => d.paiements.filter((p) => p.facture_id === id);
  const nomClient = (id: string) => d.clients.find((c) => c.id === id)?.denomination ?? "—";

  const numero = () => {
    const an = new Date().getFullYear();
    const prefixe = `FAC/${an}/`;
    const n = d.factures.reduce((max, f) => {
      const suite = f.numero.startsWith(prefixe) ? Number(f.numero.slice(prefixe.length)) : 0;
      return Number.isSafeInteger(suite) ? Math.max(max, suite) : max;
    }, 0) + 1;
    return `FAC/${an}/${String(n).padStart(4, "0")}`;
  };

  const tauxDefaut = { CDF: 1, EUR: d.tauxEur, USD: d.taux };
  const vide = (): Facture => ({
    id: "", numero: numero(), client_id: d.clients[0]?.id ?? "", objet: "",
    date: today(), echeance: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    devise: deviseNouvelle, taux: tauxDefaut[deviseNouvelle], lignes: [{ designation: "", qte: 1, pu: 0 }],
    statut: "brouillon", annulee_motif: null, def_reference: null, def_path: null, def_nom: null,
  });

  const enregistrer = async (f: Facture) => {
    const { id, def_reference, def_path, def_nom, ...champs } = f;
    const ok = id
      ? await ecrire(supabase.from("factures").update(champs).eq("id", id))
      : await ecrire(supabase.from("factures").insert(champs));
    if (ok) setEdit(null);
  };

  const annuler = async (f: Facture) => {
    const motif = prompt(`Annuler la facture ${f.numero} ?\n\nMotif (il restera dans l'historique) :`);
    if (!motif?.trim()) return;
    await ecrire(supabase.from("factures").update({ statut: "annulee", annulee_motif: motif }).eq("id", f.id));
  };

  // Les quatre états demandés. Deux viennent de la base, deux du calcul —
  // l'utilisateur, lui, n'a pas à connaître la différence.
  const ETATS: { v: "tous" | EtatCode; l: string }[] = [
    { v: "tous", l: "Toutes" },
    { v: "brouillon", l: "Brouillons" },
    { v: "emise", l: "Émises" },
    { v: "en_souffrance", l: "En souffrance" },
    { v: "paye", l: "Payées" },
    { v: "annulee", l: "Annulées" },
  ];

  const compte = (v: "tous" | EtatCode) =>
    v === "tous" ? d.factures.length
      : d.factures.filter((f) => etatFacture(f, paiementsDe(f.id)).code === v).length;

  const liste = d.factures.filter((f) => {
    const e = etatFacture(f, paiementsDe(f.id));
    if (filtre !== "tous" && e.code !== filtre) return false;
    if (!q) return true;
    const t = q.toLowerCase();
    return f.numero.toLowerCase().includes(t)
      || nomClient(f.client_id).toLowerCase().includes(t)
      || (f.objet ?? "").toLowerCase().includes(t)
      || f.lignes.some((l) => l.designation.toLowerCase().includes(t));
  });

  return (
    <div className="space-y-5">
      <Titre action={
        <div className="flex gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-3 text-ciel-300" />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Numéro, client, libellé…" className={`${inputCls} pl-9`} />
          </div>
          {peutEcrire && d.clients.length > 0 && (
            <Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Nouvelle facture</Btn>
          )}
        </div>
      }>Factures</Titre>

      {peutEcrire && <DeviseNouveauDocument valeur={deviseNouvelle} choisir={setDeviseNouvelle} />}

      {/* Filtres par état. Chaque onglet porte son compte : on sait ce qu'on
          va trouver avant de cliquer. */}
      <div className="flex flex-wrap gap-1.5">
        {ETATS.map((e) => {
          const n = compte(e.v);
          const actif = filtre === e.v;
          return (
            <button
              key={e.v} onClick={() => setFiltre(e.v)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                actif ? "bg-navy-900 text-white" : "bg-white text-acier ring-1 ring-ciel-100 hover:bg-ciel-50"
              } ${n === 0 && !actif ? "opacity-40" : ""}`}
            >
              {e.l}
              <span className={actif ? "text-ciel-300" : "text-ciel-300"}>{n}</span>
            </button>
          );
        })}
      </div>

      {d.clients.length === 0 ? (
        <Empty icon={Users} titre="Ajoutez d'abord un client : une facture a besoin d'un destinataire." />
      ) : liste.length === 0 ? (
        <Empty icon={FileText} titre={q || filtre !== "tous" ? "Aucune facture ne correspond." : "Aucune facture."} />
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-carte ring-1 ring-ciel-100">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-ciel-100 text-left text-xs uppercase tracking-wide text-acier">
              <tr>
                {["Numéro", "Client", "Objet", "Échéance"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                <th className="px-4 py-3 text-right font-medium">Montant</th>
                <th className="px-4 py-3 text-right font-medium">Reste</th>
                <th className="px-4 py-3 font-medium">État</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ciel-100">
              {liste.map((f) => {
                const pmts = paiementsDe(f.id);
                const e = etatFacture(f, pmts);
                return (
                  <tr key={f.id} className={`hover:bg-ciel-50 ${f.statut === "annulee" ? "opacity-50" : ""}`}>
                    <td className="px-4 py-3 font-mono text-xs">{f.numero}</td>
                    <td className="px-4 py-3">{nomClient(f.client_id)}</td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-xs text-acier">{f.objet}</td>
                    <td className="px-4 py-3 font-mono text-xs text-acier">{dateFr(f.echeance)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {fmt(totalFacture(f), f.devise)} <span className="text-xs text-acier">{f.devise}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Money cdf={Math.max(0, resteCdf(f, pmts))} size="sm"
                        tone={e.code === "en_souffrance" ? "text-red-600" : ""} />
                    </td>
                    <td className="px-4 py-3"><Tag tone={e.tone}>{e.label}</Tag></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-0.5">
                        <button onClick={() => setImprimer(f)} title="Imprimer ou enregistrer en PDF"
                          className="rounded p-1.5 text-acier hover:bg-ciel-100"><Printer size={15} /></button>
                        <button onClick={() => setHisto(f)} title="Historique"
                          className="rounded p-1.5 text-acier hover:bg-ciel-100"><History size={15} /></button>
                        {peutEcrire && f.statut !== "annulee" && (
                          <>
                            {e.code !== "paye" && f.statut === "emise" && (
                              <button onClick={() => setPayer(f)} title="Enregistrer un encaissement"
                                className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"><Check size={15} /></button>
                            )}
                            <button onClick={() => setEdit(f)} title="Modifier"
                              className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={15} /></button>
                            <button onClick={() => annuler(f)} title="Annuler"
                              className="rounded p-1.5 text-amber-600 hover:bg-amber-50"><Ban size={15} /></button>
                          </>
                        )}
                        {/^DEMO\/(AT|IM)\/00[1-5]$/.test(f.numero) ? (
                          <button type="button" onClick={() => telechargerDemo(f)}
                            className="rounded px-2 py-1 text-xs font-semibold text-acier hover:bg-ciel-50">
                            PDF test
                          </button>
                        ) : f.statut !== "brouillon" && <button type="button" onClick={() => setFiscalId(f.id)}
                          className="rounded px-2 py-1 text-xs font-semibold text-acier hover:bg-ciel-50">
                          {f.def_reference && f.def_path ? "Pièce DEF" : "Suivi DGI"}
                        </button>}
                        {peutEcrire && f.statut === "brouillon" && (
                          <button
                            onClick={() => confirm(`Supprimer définitivement ${f.numero} ?`)
                              && ecrire(supabase.from("factures").delete().eq("id", f.id))}
                            title="Supprimer (brouillon uniquement)"
                            className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={15} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-ciel-300">
        Une facture émise ne se supprime plus : elle s'annule, avec un motif, et la trace reste.
      </p>

      {erreurPdf && <p role="alert" className="text-sm text-red-700">{erreurPdf}</p>}

      {edit && <FormFacture f={edit} clients={d.clients} tauxDefaut={tauxDefaut} onSave={enregistrer} onClose={() => setEdit(null)} />}

      {payer && (
        <FormPaiement
          f={payer} tauxDefaut={tauxDefaut} reste={Math.max(0, resteCdf(payer, paiementsDe(payer.id)))}
          onClose={() => setPayer(null)}
          onSave={async (p) => {
            if (await ecrire(supabase.from("paiements").insert({ ...p, facture_id: payer.id }))) setPayer(null);
          }}
        />
      )}

      {imprimer && (
        <VueImpression
          f={imprimer} client={d.clients.find((c) => c.id === imprimer.client_id)}
          paiements={paiementsDe(imprimer.id)} onClose={() => setImprimer(null)}
        />
      )}

      {fiscale && (
        <SuiviFiscal key={fiscale.id} f={fiscale} onClose={() => setFiscalId(null)}
          enregistrer={(champs) => ecrire(supabase.from("factures").update(champs).eq("id", fiscale.id))} />
      )}

      {histo && (
        <VueHistorique
          f={histo} lignes={d.historique.filter((h) => h.facture_id === histo.id)}
          onClose={() => setHisto(null)} charger={charger}
        />
      )}
    </div>
  );
}

function SuiviFiscal({ f, onClose, enregistrer }: {
  f: Facture;
  onClose: () => void;
  enregistrer: (champs: Partial<Facture>) => Promise<boolean>;
}) {
  const [reference, setReference] = useState(f.def_reference ?? "");
  const [erreur, setErreur] = useState("");
  const sauvegarder = async (champs: Partial<Facture>) => {
    const ok = await enregistrer(champs);
    setErreur(ok ? "" : "Enregistrement impossible. Vérifiez la référence et vos accès.");
    return ok;
  };
  return (
    <Modal title={`Suivi DGI · ${f.numero}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-acier">
          Émettez la facture avec le dispositif fiscal de l’entreprise. Renseignez la référence délivrée
          par le DEF et joignez le PDF officiel avec son code de vérification.
        </p>
        <a href="https://edef.dgirdc.cd/" target="_blank" rel="noreferrer"
          className="text-sm text-acier underline">Ouvrir e-DEF de la DGI</a>
        <Field label="Référence délivrée par le DEF">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Btn disabled={reference.trim() === (f.def_reference ?? "")}
          onClick={() => sauvegarder({ def_reference: reference.trim() || null })}>Enregistrer la référence</Btn>
        <Fichier telechargerPdf dossier="factures-def" base={f.id} chemin={f.def_path} nom={f.def_nom} libelle="Joindre le PDF émis par le DEF"
          onChange={({ path, nom }) => sauvegarder({ def_path: path, def_nom: nom })} />
        {erreur && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------- impression */

function VueImpression({
  f, client, paiements, onClose,
}: { f: Facture; client: Client | undefined; paiements: Paiement[]; onClose: () => void }) {
  const entreprise = useEntreprise();
  const [erreur, setErreur] = useState("");
  const [telechargement, setTelechargement] = useState(false);
  const aSigner = f.statut === "emise" && reserveAuxDocumentsReels(f.numero);
  const [marques, setMarques] = useState<Marques | null>(aSigner ? null : {});
  const [erreurMarques, setErreurMarques] = useState("");
  const [avecCachet, setAvecCachet] = useState(false);
  const { cachet, ...sansCachet } = marques ?? {};
  const marquesChoisies = avecCachet && cachet ? { ...sansCachet, cachet } : sansCachet;
  useEffect(() => {
    if (!aSigner) return;
    let actif = true;
    chargerMarques(entreprise).then(
      (v) => { if (actif) setMarques(v); },
      (e: Error) => { if (actif) setErreurMarques(e.message); },
    );
    return () => { actif = false; };
  }, [aSigner, entreprise]);
  const pdf = async () => {
    setErreur(""); setTelechargement(true);
    try {
      await telechargerDocument(entreprise, f, client, { proforma: false, paiements, statut: f.statut }, marquesChoisies);
    } catch (e) { setErreur((e as Error).message); }
    finally { setTelechargement(false); }
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div className="a-imprimer fixed inset-0 z-50 overflow-y-auto bg-navy-950/50 p-4 backdrop-blur-sm sm:p-8">
      <div className="rien-a-imprimer mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3">
        <p className="text-sm font-medium text-white">Facture {f.numero}</p>
        <div className="flex gap-2">
          <Btn onClick={onClose}>Fermer</Btn>
          <Btn disabled={marques === null} onClick={() => window.print()} title="Imprimer"><Printer size={15} /> Imprimer</Btn>
          <Btn variant="primary" disabled={telechargement || marques === null} onClick={pdf}>Télécharger le PDF</Btn>
        </div>
      </div>

      {aSigner && <label className="rien-a-imprimer mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm text-navy-900">
        <input type="checkbox" checked={avecCachet} disabled={!cachet || telechargement}
          onChange={(e) => setAvecCachet(e.target.checked)} />
        Inclure le cachet de l’entreprise
        {marques && !cachet && <span className="text-xs text-acier">Aucun cachet configuré.</span>}
      </label>}
      {(erreur || erreurMarques) && <p role="alert" className="rien-a-imprimer mx-auto mb-3 max-w-[210mm] rounded bg-red-50 p-3 text-red-700">{erreur || erreurMarques}</p>}
      <div className="mx-auto max-w-[210mm] rounded-xl bg-white shadow-2xl">
        <FacturePapier f={f} client={client} paiements={paiements} marques={marquesChoisies} />
      </div>

      <p className="rien-a-imprimer mx-auto mt-4 max-w-[210mm] text-center text-xs text-ciel-300">
        Dans la boîte d'impression, choisissez « Enregistrer au format PDF » comme destination.
        Décochez « En-têtes et pieds de page » pour un rendu propre.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------- historique */

const LIBELLE_ACTION: Record<string, { l: string; c: string }> = {
  creation: { l: "Créée", c: "text-acier" },
  modification: { l: "Modifiée", c: "text-amber-600" },
  emission: { l: "Émise", c: "text-navy-900" },
  annulation: { l: "Annulée", c: "text-red-600" },
  encaissement: { l: "Encaissement", c: "text-emerald-600" },
  suppression_encaissement: { l: "Encaissement supprimé", c: "text-red-600" },
};

function VueHistorique({
  f, lignes, onClose, charger,
}: { f: Facture; lignes: HistoriqueFacture[]; onClose: () => void; charger: () => Promise<void> }) {
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal title={`Historique · ${f.numero}`} onClose={onClose}>
      {lignes.length === 0 ? (
        <p className="py-8 text-center text-sm text-acier">
          Aucune trace. Si cette facture est antérieure à la migration 003, c'est normal :
          l'historique ne remonte pas le temps.
        </p>
      ) : (
        <ol className="space-y-3">
          {lignes.map((h) => {
            const a = LIBELLE_ACTION[h.action] ?? { l: h.action, c: "text-acier" };
            const champs = (h.detail as { champs?: Record<string, [unknown, unknown]> }).champs;
            return (
              <li key={h.id} className="flex gap-3 border-b border-ciel-100 pb-3 last:border-0">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orchidee" />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${a.c}`}>{a.l}</p>
                  <p className="text-xs text-acier">
                    {h.acteur_nom ?? "—"} ·{" "}
                    {new Date(h.at).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
                  </p>

                  {champs && (
                    <ul className="mt-1.5 space-y-0.5">
                      {Object.entries(champs).map(([champ, [avant, apres]]) => (
                        <li key={champ} className="font-mono text-xs text-acier">
                          {champ} : <span className="text-red-500 line-through">{String(avant ?? "—")}</span>
                          {" → "}
                          <span className="text-emerald-600">{String(apres ?? "—")}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {h.action === "encaissement" && (
                    <p className="mt-1 font-mono text-xs text-emerald-600">
                      {String(h.detail.montant)} {String(h.detail.devise)} · {String(h.detail.compte)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-5 rounded-lg bg-ciel-50 px-3 py-2.5 text-xs leading-relaxed text-acier">
        Cet historique est écrit par la base, jamais par l'application. Personne ne peut modifier
        une facture sans laisser de trace — pas même un administrateur depuis l'interface.
      </p>
    </Modal>
  );
}


function Proformas({ d, supabase, charger }: P) {
  const entreprise = useEntreprise();
  const [deviseNouvelle, setDeviseNouvelle] = useState<Devise>("CDF");
  const [edition, setEdition] = useState<Facture | null>(null);
  const [erreur, setErreur] = useState("");
  const [telechargement, setTelechargement] = useState<string | null>(null);
  const client = (id: string) => d.clients.find((c) => c.id === id);

  const tauxDefaut = { CDF: 1, EUR: d.tauxEur, USD: d.taux };
  const nouvelle = (): Facture => {
    const date = today();
    const prefixe = `PRO/${date.slice(0, 4)}/`;
    const prochain = Math.max(0, ...d.proformas.map((p) => p.numero.startsWith(prefixe)
      ? Number(p.numero.slice(prefixe.length)) || 0 : 0)) + 1;
    return {
      id: "", numero: prefixe + String(prochain).padStart(4, "0"), client_id: d.clients[0]?.id ?? "",
      objet: "", date, echeance: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      devise: deviseNouvelle, taux: tauxDefaut[deviseNouvelle], lignes: [{ designation: "", qte: 1, pu: 0 }],
      statut: "brouillon", annulee_motif: null, def_reference: null, def_path: null, def_nom: null,
    };
  };

  const enregistrer = async (f: Facture) => {
    setErreur("");
    const { id, numero, client_id, objet, date, echeance, devise, taux, lignes } = f;
    if (!client_id || !numero.trim() || !date || !echeance || echeance < date ||
        !Number.isFinite(taux) || taux <= 0 ||
        !lignes.length || lignes.some((l) => !l.designation.trim() || !Number.isFinite(l.qte) ||
          l.qte <= 0 || !Number.isFinite(l.pu) || l.pu < 0)) {
      setErreur("Vérifiez le client, le numéro, la date de validité, le taux et les lignes.");
      return;
    }
    const champs = { numero: numero.trim(), client_id, objet, date, echeance, devise, taux, lignes };
    const { error } = id ? await supabase.from("proformas").update(champs).eq("id", id)
      : await supabase.from("proformas").insert(champs);
    if (error) { setErreur(error.code === "23505" ? "Ce numéro de proforma est déjà utilisé." : error.message); return; }
    setEdition(null);
    await charger();
  };

  const telecharger = async (proforma: Proforma) => {
    setErreur(""); setTelechargement(proforma.id);
    try {
      await telechargerDocument(entreprise, proforma, client(proforma.client_id),
        { proforma: true, comptes: d.comptesBancaires });
    } catch (e) { setErreur((e as Error).message); }
    finally { setTelechargement(null); }
  };

  return <div className="space-y-5">
    <Titre action={<Btn disabled={!d.clients.length} variant="primary" onClick={() => { setErreur(""); setEdition(nouvelle()); }}>
      <Plus size={15} /> Nouvelle proforma
    </Btn>}>Proformas</Titre>
    <DeviseNouveauDocument valeur={deviseNouvelle} choisir={setDeviseNouvelle} />
    {!d.clients.length && <p className="text-sm text-acier">Créez un client pour établir une proforma.</p>}
    {erreur && !edition && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
    <div className="overflow-x-auto rounded-xl bg-white shadow-carte ring-1 ring-ciel-100">
      <table className="w-full min-w-[610px] text-sm">
        <thead className="border-b border-ciel-100 text-left text-xs uppercase text-acier">
          <tr>{["Numéro", "Client", "Validité", "Total", "Actions"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-ciel-100">
          {d.proformas.map((f) => <tr key={f.id}>
            <td className="px-4 py-3 font-mono">{f.numero}</td>
            <td className="px-4 py-3">{client(f.client_id)?.denomination ?? "—"}</td>
            <td className="px-4 py-3">{dateFr(f.echeance)}</td>
            <td className="px-4 py-3 font-medium">{fmt(totalFacture(f), f.devise)} {f.devise}</td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-2">
                <Btn onClick={() => { setErreur(""); setEdition({ ...f, statut: "brouillon",
                  annulee_motif: null, def_reference: null, def_path: null, def_nom: null }); }}>Modifier</Btn>
                <Btn disabled={telechargement !== null} onClick={() => telecharger(f)}>Télécharger le PDF</Btn>
              </div>
              {!d.comptesBancaires.some((c) => c.devise === f.devise) &&
                <p className="mt-1 text-xs text-acier">Aucun compte de paiement configuré en {f.devise}.</p>}
            </td>
          </tr>)}
          {!d.proformas.length && <tr><td className="p-5 text-center text-acier" colSpan={5}>Aucune proforma.</td></tr>}
        </tbody>
      </table>
    </div>
    {edition && <FormFacture f={edition} clients={d.clients} tauxDefaut={tauxDefaut} proforma erreur={erreur}
      onSave={enregistrer} onClose={() => { setErreur(""); setEdition(null); }} />}
  </div>;
}

function FormFacture({
  f, clients, onSave, onClose, proforma = false, erreur, tauxDefaut,
}: { f: Facture; clients: Client[]; onSave: (f: Facture) => void | Promise<void>; onClose: () => void;
  proforma?: boolean; erreur?: string; tauxDefaut: Record<Devise, number> }) {
  const [v, setV] = useState(f);
  const [busy, setBusy] = useState(false);
  const [erreurTaux, setErreurTaux] = useState("");
  const maj = (k: keyof Facture) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value } as Facture);
  const majLigne = (i: number, k: string, val: string) => {
    const l = [...v.lignes];
    l[i] = { ...l[i], [k]: k === "designation" ? val : Number(val) };
    setV({ ...v, lignes: l });
  };
  const envoyer = async (statut: "brouillon" | "emise") => {
    if (v.devise !== "CDF" && (!Number.isFinite(Number(v.taux)) || Number(v.taux) <= 0)) {
      setErreurTaux(`Renseignez le taux en FC pour 1 ${v.devise}.`);
      return;
    }
    setErreurTaux("");
    setBusy(true);
    try { await onSave({ ...v, statut, taux: v.devise === "CDF" ? 1 : Number(v.taux) }); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={proforma ? (f.id ? `Proforma ${f.numero}` : "Nouvelle proforma")
      : f.id ? `Facture ${f.numero}` : "Nouvelle facture"} onClose={() => { if (!busy) onClose(); }} wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Devise">
            <Select aria-label="Devise" value={v.devise} onChange={(e) => {
              const devise = e.target.value as Devise;
              setErreurTaux("");
              setV({ ...v, devise, taux: tauxDefaut[devise] });
            }}>
              {devises.map(({code, libelle}) => <option key={code} value={code}>{libelle}</option>)}
            </Select>
          </Field>
          <Field label={`Taux en FC pour 1 ${v.devise}`} hint="Ce taux est conservé sur le document.">
            <Input type="number" min="0.0001" step="any" value={v.taux || ""} onChange={maj("taux")} disabled={v.devise === "CDF"} />
          </Field>
          <Field label="Client">
            <Select aria-label="Client" value={v.client_id} onChange={maj("client_id")}>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.denomination}</option>)}
            </Select>
          </Field>
          <Field label="Numéro"><Input value={v.numero} onChange={maj("numero")} /></Field>
          <Field label="Date"><Input type="date" value={v.date} onChange={maj("date")} /></Field>
          <Field label={proforma ? "Valable jusqu’au" : "Échéance"}><Input type="date" value={v.echeance} onChange={maj("echeance")} /></Field>
        </div>

        <Field label="Objet"><Input value={v.objet ?? ""} onChange={maj("objet")} placeholder="Dashboard Power BI — phase 1" /></Field>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-acier">Lignes</span>
            <span className="text-xs text-ciel-300">Libellé · quantité · prix unitaire</span>
          </div>
          <div className="space-y-2">
            {v.lignes.map((l, i) => (
              <div key={i} className="flex gap-2">
                {/* champCls, pas inputCls : ce dernier impose w-full et écrasait
                    les largeurs — le libellé se retrouvait réduit à rien. */}
                <input value={l.designation} onChange={(e) => majLigne(i, "designation", e.target.value)}
                  placeholder="Libellé de la prestation" className={`${champCls} min-w-0 flex-1`} />
                <input type="number" value={l.qte} onChange={(e) => majLigne(i, "qte", e.target.value)}
                  title="Quantité" className={`${champCls} w-20 shrink-0 text-right font-mono`} />
                <input type="number" value={l.pu} onChange={(e) => majLigne(i, "pu", e.target.value)}
                  placeholder="P.U." title="Prix unitaire" className={`${champCls} w-32 shrink-0 text-right font-mono`} />
                {v.lignes.length > 1 && (
                  <button onClick={() => setV({ ...v, lignes: v.lignes.filter((_, j) => j !== i) })}
                    className="rounded px-2 text-red-500 hover:bg-red-50"><X size={15} /></button>
                )}
              </div>
            ))}
          </div>
          <Btn className="mt-2" onClick={() => setV({ ...v, lignes: [...v.lignes, { designation: "", qte: 1, pu: 0 }] })}>
            <Plus size={14} /> Ajouter une ligne
          </Btn>
        </div>

        <div className="flex items-baseline justify-between border-t border-ciel-100 pt-4">
          <span className="text-sm text-acier">Total</span>
          <div className="text-right">
            <p className="font-mono text-xl tabular-nums">
              {fmt(totalFacture(v), v.devise)} <span className="text-sm text-acier">{v.devise}</span>
            </p>
            {v.devise !== "CDF" && Number(v.taux) > 0 && (
              <p className="font-mono text-xs text-acier">≈ {fmt(toCdf(totalFacture(v), v.devise, v.taux))} FC</p>
            )}
          </div>
        </div>

        {(erreurTaux || erreur) && <p role="alert" className="text-sm text-red-700">{erreurTaux || erreur}</p>}
        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose} disabled={busy}>Annuler</Btn>
          {!proforma && <Btn onClick={() => envoyer("brouillon")} disabled={busy}>Garder en brouillon</Btn>}
          <Btn variant="primary" onClick={() => envoyer(proforma ? "brouillon" : "emise")} disabled={busy}>
            {proforma ? "Enregistrer la proforma" : "Émettre"}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

function FormPaiement({
  f, tauxDefaut, reste, onSave, onClose,
}: {
  f: Facture; tauxDefaut: Record<Devise, number>; reste: number;
  onSave: (p: Omit<Paiement, "id" | "facture_id">) => void; onClose: () => void;
}) {
  const calculer = (devise: Devise) => {
    const taux = tauxDefaut[devise] || (devise === f.devise ? f.taux : 0);
    return { devise, taux, montant: taux > 0 ? Math.round((reste / taux) * 100) / 100 : 0,
      compte: `Banque ${devise}` };
  };
  const [p, setP] = useState(() => ({ date: today(), ...calculer(f.devise) }));
  const [erreur, setErreur] = useState("");
  return (
    <Modal title={`Encaissement · ${f.numero}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="rounded border border-ciel-100 bg-ciel-50 px-3 py-2 text-sm text-acier">
          Reste dû : <Money cdf={reste} size="sm" tone="text-navy-900" />
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} /></Field>
          <Field label="Compte">
            <Select value={p.compte} onChange={(e) => setP({ ...p, compte: e.target.value })}>
              {Array.from(new Set([...COMPTES, "Banque EUR"])).map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Montant"><Input type="number" value={p.montant} onChange={(e) => setP({ ...p, montant: Number(e.target.value) })} /></Field>
          <Field label="Devise">
            <Select aria-label="Devise" value={p.devise} onChange={(e) => {
              setErreur("");
              setP({ ...p, ...calculer(e.target.value as Devise) });
            }}>
              {devises.map(({code, libelle}) => <option key={code} value={code}>{libelle}</option>)}
            </Select>
          </Field>
          <Field label={`Taux en FC pour 1 ${p.devise}`}>
            <Input type="number" min="0.0001" step="any" value={p.taux || ""} onChange={(e) => setP({ ...p, taux: Number(e.target.value) })} disabled={p.devise === "CDF"} />
          </Field>
        </div>
        {erreur && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" onClick={() => {
            if (!p.date || !Number.isFinite(p.montant) || p.montant <= 0 || !Number.isFinite(p.taux) || p.taux <= 0) {
              setErreur("Indiquez une date, un montant positif et un taux valide.");
              return;
            }
            setErreur("");
            onSave(p);
          }}>Enregistrer</Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ==================================================================== CLIENTS */

function Clients({ d, ecrire, supabase, ...reste }: P) {
  const [edit, setEdit] = useState<Partial<Client> | null>(null);
  const [fiche, setFiche] = useState<Client | null>(null);
  const vide = { denomination: "", contact: "", email: "", phone: "", adresse: "", rccm: "", nif: "" };

  const facturesDe = (id: string) => d.factures.filter((f) => f.client_id === id);
  const contratsDe = (id: string) => d.contrats.filter((c) => c.client_id === id);
  const pmts = (id: string) => d.paiements.filter((p) => p.facture_id === id);

  const chiffres = (id: string) => {
    const emises = facturesDe(id).filter((f) => f.statut === "emise");
    const facture = emises.reduce((s, f) => s + toCdf(totalFacture(f), f.devise, f.taux), 0);
    const du = emises.reduce((s, f) => s + Math.max(0, resteCdf(f, pmts(f.id))), 0);
    const retard = emises.filter((f) => etatFacture(f, pmts(f.id)).code === "en_souffrance").length;
    return { facture, du, retard, nb: facturesDe(id).length, contrats: contratsDe(id).filter((c) => c.statut === "actif").length };
  };

  const save = async (x: Partial<Client>) => {
    const { id, ...champs } = x;
    const ok = id
      ? await ecrire(supabase.from("clients").update(champs).eq("id", id))
      : await ecrire(supabase.from("clients").insert(champs));
    if (ok) setEdit(null);
  };

  return (
    <div className="space-y-5">
      <Titre action={<Btn variant="primary" onClick={() => setEdit(vide)}><Plus size={15} /> Ajouter un client</Btn>}>
        Clients
      </Titre>

      {d.clients.length === 0 ? (
        <Empty icon={Users} titre="Aucun client."
          action={<Btn variant="primary" onClick={() => setEdit(vide)}><Plus size={15} /> Ajouter un client</Btn>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.clients.map((c) => {
            const k = chiffres(c.id);
            return (
              <div key={c.id} className="flex flex-col rounded-xl bg-white p-4 shadow-carte ring-1 ring-ciel-100 transition-shadow hover:shadow-leve">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.denomination}</p>
                    <p className="truncate text-xs text-acier">{c.contact || c.email || "—"}</p>
                  </div>
                  <div className="flex shrink-0">
                    <button onClick={() => setEdit(c)} className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={14} /></button>
                    <button onClick={() => confirm(`Supprimer ${c.denomination} ?`) && ecrire(supabase.from("clients").delete().eq("id", c.id))}
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                  </div>
                </div>

                <div className="mt-3 border-t border-ciel-100 pt-3">
                  <p className="text-xs text-acier">Facturé</p>
                  <Money cdf={k.facture} size="sm" />
                  {k.du > 0 && (
                    <p className="mt-1 text-xs">
                      <span className="text-acier">Dû : </span>
                      <span className={k.retard ? "font-medium text-red-600" : "text-amber-600"}>{fmt(k.du)} FC</span>
                      {k.retard > 0 && <span className="text-red-600"> · {k.retard} en souffrance</span>}
                    </p>
                  )}
                </div>

                {/* Le client n'est pas une fiche d'adresse : c'est un dossier.
                    Un clic doit donner ses factures et ses contrats. */}
                <button
                  onClick={() => setFiche(c)}
                  className="mt-3 flex items-center justify-between rounded-lg bg-ciel-50 px-3 py-2 text-xs font-medium text-navy-900 transition-colors hover:bg-ciel-100"
                >
                  <span>{k.nb} facture{k.nb > 1 ? "s" : ""} · {k.contrats} contrat{k.contrats > 1 ? "s" : ""} actif{k.contrats > 1 ? "s" : ""}</span>
                  <ChevronRight size={14} className="text-orchidee" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <FormSimple titre={edit.id ? "Modifier le client" : "Nouveau client"} v={edit} onClose={() => setEdit(null)} onSave={save}
          champs={[
            { k: "denomination", l: "Dénomination", req: true },
            { k: "contact", l: "Personne de contact" },
            { k: "email", l: "Email", type: "email" },
            { k: "phone", l: "Téléphone" },
            { k: "adresse", l: "Adresse" },
            { k: "rccm", l: "RCCM" },
            { k: "nif", l: "NIF", hint: "Utile : il apparaîtra sur les factures." },
          ]} />
      )}

      {fiche && (
        <FicheClient
          c={fiche} d={d} onClose={() => setFiche(null)}
          factures={facturesDe(fiche.id)} contrats={contratsDe(fiche.id)}
        />
      )}
    </div>
  );
}

/** Le dossier d'un client : ce qu'on lui a facturé, ce qu'il doit, ce qui le lie. */
function FicheClient({
  c, d, factures, contrats, onClose,
}: { c: Client; d: Data; factures: Facture[]; contrats: Contrat[]; onClose: () => void }) {
  const pmts = (id: string) => d.paiements.filter((p) => p.facture_id === id);

  const total = factures.filter((f) => f.statut === "emise")
    .reduce((s, f) => s + toCdf(totalFacture(f), f.devise, f.taux), 0);
  const du = factures.filter((f) => f.statut === "emise")
    .reduce((s, f) => s + Math.max(0, resteCdf(f, pmts(f.id))), 0);

  return (
    <Modal title={c.denomination} onClose={onClose} wide>
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-ciel-100 ring-1 ring-ciel-100">
          {[
            { l: "Facturé", v: total, t: "" },
            { l: "Reste dû", v: du, t: du > 0 ? "text-amber-600" : "text-emerald-600" },
            { l: "Encaissé", v: total - du, t: "text-emerald-600" },
          ].map((x) => (
            <div key={x.l} className="bg-white px-3 py-3">
              <p className="text-xs uppercase tracking-wide text-acier">{x.l}</p>
              <p className="mt-1"><Money cdf={x.v} size="sm" tone={x.t} /></p>
            </div>
          ))}
        </div>

        {(c.rccm || c.nif || c.adresse || c.email || c.phone) && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg bg-ciel-50 px-4 py-3 text-xs">
            {[["Contact", c.contact], ["Adresse", c.adresse], ["Email", c.email],
              ["Téléphone", c.phone], ["RCCM", c.rccm], ["N° Impôt", c.nif]]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="w-20 shrink-0 text-acier">{k}</dt>
                  <dd className="min-w-0 truncate font-medium">{v}</dd>
                </div>
              ))}
          </dl>
        )}

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-acier">
            Factures ({factures.length})
          </h3>
          {factures.length === 0 ? (
            <p className="rounded-lg border border-dashed border-ciel-200 py-6 text-center text-xs text-acier">
              Aucune facture pour ce client.
            </p>
          ) : (
            <ul className="divide-y divide-ciel-100 rounded-lg ring-1 ring-ciel-100">
              {factures.map((f) => {
                const e = etatFacture(f, pmts(f.id));
                return (
                  <li key={f.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="w-28 shrink-0 font-mono text-xs">{f.numero}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-acier">{f.objet || "—"}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums">
                      {fmt(totalFacture(f), f.devise)} {f.devise}
                    </span>
                    <Tag tone={e.tone}>{e.label}</Tag>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-acier">
            Contrats ({contrats.length})
          </h3>
          {contrats.length === 0 ? (
            <p className="rounded-lg border border-dashed border-ciel-200 py-6 text-center text-xs text-acier">
              Aucun contrat pour ce client.
            </p>
          ) : (
            <ul className="divide-y divide-ciel-100 rounded-lg ring-1 ring-ciel-100">
              {contrats.map((ct) => (
                <li key={ct.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="w-28 shrink-0 font-mono text-xs">{ct.reference}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-acier">{ct.objet || "—"}</span>
                  <span className="shrink-0 text-xs text-acier">
                    {ct.date_fin ? `→ ${dateFr(ct.date_fin)}` : "indéterminé"}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums">
                    {fmt(ct.montant, ct.devise)} {ct.devise}
                  </span>
                  <Tag tone={ct.statut === "actif" ? "ok" : "muted"}>{ct.statut}</Tag>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}


/* =================================================================== DÉPENSES */

function Depenses({ d, profil, peutEcrire, peutVoirArgent, ecrire, supabase }: P) {
  const entreprise = useEntreprise();
  const [edit, setEdit] = useState<Partial<Depense> | null>(null);

  // Un membre ne voit que SES dépenses (la RLS le garantit déjà côté base ;
  // ici on ne fait qu'afficher ce qu'il a le droit de voir).
  const vide = (): Partial<Depense> => ({
    date: today(), categorie: "Autre", description: "", montant: 0,
    devise: "USD" as Devise, taux: d.taux, compte: "Caisse",
    engage_par: profil.id, engage_nom: profil.full_name,
    statut_paiement: "paye", statut: "brouillon",
  });

  // Seules les vraies sorties (validées + payées/remboursées) comptent au total.
  const total = d.depenses.reduce((s, x) => s + depenseSortieCdf(x), 0);
  const aRembourser = d.depenses
    .filter((x) => x.statut === "validee" && x.statut_paiement === "a_rembourser")
    .reduce((s, x) => s + toCdf(x.montant, x.devise, x.taux), 0);
  const brouillons = d.depenses.filter((x) => x.statut === "brouillon").length;

  const parCat = useMemo(() => {
    const m: Record<string, number> = {};
    d.depenses.forEach((x) => { m[x.categorie] = (m[x.categorie] || 0) + depenseSortieCdf(x); });
    return Object.entries(m).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  }, [d.depenses]);

  const save = async (x: Partial<Depense>) => {
    const { id, ...c } = x;
    const champs = {
      ...c,
      taux: c.devise === "CDF" ? 1 : Number(c.taux),
      montant: Number(c.montant),
      rembourse_le: c.statut_paiement === "rembourse" ? (c.rembourse_le || today()) : null,
    };
    const ok = id
      ? await ecrire(supabase.from("depenses").update(champs).eq("id", id))
      : await ecrire(supabase.from("depenses").insert(champs));
    if (ok) setEdit(null);
  };

  const nomStatut = (x: Depense) => {
    if (x.statut === "brouillon") return { l: "Incomplète", tone: "muted" as const };
    if (x.statut_paiement === "a_rembourser") return { l: "À rembourser", tone: "wait" as const };
    if (x.statut_paiement === "rembourse") return { l: "Remboursée", tone: "ok" as const };
    return { l: "Payée", tone: "ok" as const };
  };

  return (
    <div className="space-y-6">
      <Titre action={<Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter une dépense</Btn>}>
        Dépenses
      </Titre>

      <div className="flex flex-wrap gap-4 text-sm text-acier">
        <span>Total sorti : <Money cdf={total} size="sm" tone="text-red-600" /></span>
        {peutVoirArgent && aRembourser > 0 && (
          <span>À rembourser : <Money cdf={aRembourser} size="sm" tone="text-amber-600" /></span>
        )}
        {brouillons > 0 && (
          <span className="text-amber-600">{brouillons} sans justificatif</span>
        )}
      </div>

      {parCat.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {parCat.map(([c, m]) => (
            <span key={c} className="rounded bg-white px-3 py-1.5 text-xs shadow-carte ring-1 ring-ciel-100">
              {c} · <span className="chiffre text-acier">{fmt(m)} FC</span>
            </span>
          ))}
        </div>
      )}

      {d.depenses.length === 0 ? (
        <Empty icon={Wallet} titre="Aucune dépense enregistrée."
          action={<Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter une dépense</Btn>} />
      ) : (
        <div className="overflow-hidden rounded-xl bg-white shadow-carte ring-1 ring-ciel-100">
          {d.depenses.map((x) => {
            const st = nomStatut(x);
            const modifiable = peutVoirArgent || (x.engage_par === profil.id && x.statut === "brouillon");
            return (
              <div key={x.id} className="flex items-center gap-3 border-b border-ciel-100 px-4 py-3 last:border-0">
                <span className="w-24 shrink-0 chiffre text-xs text-acier">{dateFr(x.date)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{x.description || x.categorie}</p>
                  <p className="text-xs text-acier">
                    {x.categorie} · {x.compte}
                    {x.engage_nom && <span> · engagée par {x.engage_nom}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Tag tone={st.tone}>{st.l}</Tag>
                  {x.justif_path ? (
                    <button
                      onClick={async () => {
                        try {
                          const { lienSigne } = await import("@/lib/storage");
                          window.open(await lienSigne(x.justif_path!, entreprise), "_blank", "noopener");
                        } catch (e) { alert((e as Error).message); }
                      }}
                      title="Voir le justificatif"
                      className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                    ><FileText size={14} /></button>
                  ) : (
                    <span title="Justificatif manquant" className="text-amber-500"><AlertTriangle size={14} /></span>
                  )}
                  <span className="chiffre text-sm text-red-600">
                    {fmt(x.montant, x.devise)} <span className="text-xs text-acier">{x.devise}</span>
                  </span>
                  {modifiable && (
                    <>
                      <button onClick={() => setEdit(x)} className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={14} /></button>
                      <button onClick={() => ecrire(supabase.from("depenses").delete().eq("id", x.id))}
                        className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {edit && <FormDepense x={edit} profil={profil} peutVoirArgent={peutVoirArgent}
        employes={d.employes} onSave={save} onClose={() => setEdit(null)}
        onJustif={(v) => setEdit({ ...edit, justif_path: v.path, justif_nom: v.nom })} />}
    </div>
  );
}

function FormDepense({
  x: init, profil, peutVoirArgent, employes, onSave, onClose, onJustif,
}: {
  x: Partial<Depense>; profil: Profile; peutVoirArgent: boolean;
  employes: Employe[];
  onSave: (x: Partial<Depense>) => void; onClose: () => void;
  onJustif: (v: { path: string | null; nom: string | null }) => void;
}) {
  const [v, setV] = useState<Partial<Depense>>(init);
  const [err, setErr] = useState("");
  const maj = (k: keyof Depense) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value });

  // Sauver EN BROUILLON n'exige rien. VALIDER exige la pièce.
  const enregistrer = (statut: "brouillon" | "validee") => {
    if (statut === "validee" && !v.justif_path) {
      return setErr("Pour valider, joignez d'abord la pièce justificative (facture, reçu…).");
    }
    if (!Number(v.montant) || Number(v.montant) <= 0) {
      return setErr("Le montant doit être supérieur à zéro.");
    }
    onSave({ ...v, statut });
  };

  const estAvance = v.statut_paiement === "a_rembourser" || v.statut_paiement === "rembourse";

  return (
    <Modal title={v.id ? "Modifier la dépense" : "Nouvelle dépense"} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={v.date ?? today()} onChange={maj("date")} /></Field>
          <Field label="Catégorie">
            <Select value={v.categorie} onChange={maj("categorie")}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
        </div>

        <Field label="Description">
          <Input value={v.description ?? ""} onChange={maj("description")} placeholder="Abonnement Vercel — juillet" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Montant"><Input type="number" value={v.montant} onChange={maj("montant")} /></Field>
          <Field label="Devise">
            <Select value={v.devise} onChange={(e) => setV({ ...v, devise: e.target.value as Devise, taux: e.target.value === "CDF" ? 1 : v.taux })}>
              <option value="USD">USD</option><option value="CDF">CDF</option>
            </Select>
          </Field>
          <Field label="Taux"><Input type="number" value={v.taux} onChange={maj("taux")} disabled={v.devise === "CDF"} /></Field>
        </div>

        {/* Qui a engagé la dépense. Un membre ne peut mettre que lui-même ;
            admin/finance peuvent désigner quelqu'un d'autre. */}
        <Field label="Engagée par" hint={peutVoirArgent ? "Qui a réellement fait la dépense." : "Vous. Une dépense se saisit à son propre nom."}>
          {peutVoirArgent ? (
            <Select
              value={v.engage_par ?? profil.id}
              onChange={(e) => {
                const emp = employes.find((x) => x.id === e.target.value);
                const prof = e.target.value === profil.id;
                setV({ ...v, engage_par: e.target.value,
                  engage_nom: prof ? profil.full_name : (emp?.nom ?? "") });
              }}
            >
              <option value={profil.id}>{profil.full_name} (vous)</option>
              {employes.filter((emp) => emp.email !== profil.email).map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.nom}</option>
              ))}
            </Select>
          ) : (
            <Input value={profil.full_name} disabled />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payée depuis / mode">
            <Select value={v.compte} onChange={maj("compte")}>
              {["Caisse", "Banque USD", "Banque CDF", "Mobile money", "Poche personnelle"].map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Règlement" hint="« À rembourser » = avancée de sa poche : une dette, pas une sortie.">
            <Select value={v.statut_paiement} onChange={maj("statut_paiement")}>
              <option value="paye">Payée (sortie de caisse)</option>
              <option value="a_rembourser">Avancée — à rembourser</option>
              <option value="rembourse">Remboursée</option>
            </Select>
          </Field>
        </div>

        {v.statut_paiement === "rembourse" && (
          <Field label="Remboursée le">
            <Input type="date" value={v.rembourse_le ?? today()} onChange={maj("rembourse_le")} />
          </Field>
        )}

        {estAvance && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Cette dépense a été avancée par une personne. Tant qu'elle n'est pas remboursée,
            elle apparaît comme une dette de l'entreprise et n'entame pas le solde de trésorerie.
          </p>
        )}

        {/* Justificatif — obligatoire pour valider. Se joint après une première
            sauvegarde en brouillon, car il faut un id pour ranger le fichier. */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-acier">
            Pièce justificative
          </span>
          {v.id ? (
            <Fichier
              dossier="depenses" base={v.id} chemin={v.justif_path ?? null} nom={v.justif_nom ?? null}
              libelle="Joindre la facture / le reçu (PDF ou image)"
              accept="application/pdf,image/*"
              onChange={onJustif}
            />
          ) : (
            <p className="rounded-lg border border-ciel-100 bg-ciel-50 px-3 py-2 text-xs text-acier">
              Enregistrez d'abord en brouillon : le justificatif se joint ensuite, depuis la fiche.
              Une dépense ne peut être validée sans lui.
            </p>
          )}
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}

        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn onClick={() => enregistrer("brouillon")}>Garder en brouillon</Btn>
          <Btn variant="primary" onClick={() => enregistrer("validee")}>Valider la dépense</Btn>
        </div>
      </div>
    </Modal>
  );
}


function Contrats({ d, ecrire, supabase }: P) {
  const [edit, setEdit] = useState<Partial<Contrat> | null>(null);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("tous");
  const [client, setClient] = useState("tous");
  const [echeance, setEcheance] = useState("toutes");

  const nomClient = (id: string) => d.clients.find((c) => c.id === id)?.denomination ?? "—";
  const dans45 = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);

  const vide = () => ({
    reference: `CTR/${new Date().getFullYear()}/${String(d.contrats.length + 1).padStart(3, "0")}`,
    client_id: d.clients[0]?.id ?? "", objet: "", date_debut: today(), date_fin: "",
    montant: 0, devise: "USD" as Devise, statut: "actif" as const,
  });

  const save = async (x: Partial<Contrat>) => {
    const { id, ...c } = x;
    const champs = { ...c, date_fin: c.date_fin || null, montant: Number(c.montant) };
    const ok = id
      ? await ecrire(supabase.from("contrats").update(champs).eq("id", id))
      : await ecrire(supabase.from("contrats").insert(champs));
    if (ok) setEdit(null);
  };

  const liste = d.contrats.filter((c) => {
    if (statut !== "tous" && c.statut !== statut) return false;
    if (client !== "tous" && c.client_id !== client) return false;
    if (echeance === "proche" && !(c.date_fin && c.date_fin <= dans45 && c.date_fin >= today())) return false;
    if (echeance === "depassee" && !(c.date_fin && c.date_fin < today())) return false;
    if (echeance === "indeterminee" && c.date_fin) return false;
    if (q) {
      const t = q.toLowerCase();
      if (!c.reference.toLowerCase().includes(t)
        && !(c.objet ?? "").toLowerCase().includes(t)
        && !nomClient(c.client_id).toLowerCase().includes(t)) return false;
    }
    return true;
  });

  const valeur = liste.reduce((s, c) => s + toCdf(c.montant, c.devise, d.taux), 0);
  const filtreActif = statut !== "tous" || client !== "tous" || echeance !== "toutes" || !!q;

  return (
    <div className="space-y-5">
      <Titre action={d.clients.length > 0 && (
        <Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter un contrat</Btn>
      )}>Contrats</Titre>

      {/* Les filtres sont dépliés, pas cachés derrière un bouton : on ne cherche
          pas un contrat une fois par an, on le cherche quand un client appelle. */}
      <div className="rounded-xl bg-white p-3 shadow-carte ring-1 ring-ciel-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 pr-1 text-xs font-semibold uppercase tracking-wider text-acier">
            <Filter size={13} /> Filtrer
          </span>

          <div className="relative min-w-[180px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-3 text-ciel-300" />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Référence, objet, client…" className={`${inputCls} pl-8 py-2 text-xs`} />
          </div>

          <select value={statut} onChange={(e) => setStatut(e.target.value)} className={`${champCls} w-36 py-2 text-xs`}>
            <option value="tous">Tous les statuts</option>
            {["actif", "suspendu", "termine", "resilie"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>

          <select value={client} onChange={(e) => setClient(e.target.value)} className={`${champCls} w-44 py-2 text-xs`}>
            <option value="tous">Tous les clients</option>
            {d.clients.map((c) => <option key={c.id} value={c.id}>{c.denomination}</option>)}
          </select>

          <select value={echeance} onChange={(e) => setEcheance(e.target.value)} className={`${champCls} w-44 py-2 text-xs`}>
            <option value="toutes">Toutes les échéances</option>
            <option value="proche">Échéance sous 45 jours</option>
            <option value="depassee">Échéance dépassée</option>
            <option value="indeterminee">Durée indéterminée</option>
          </select>

          {filtreActif && (
            <button
              onClick={() => { setQ(""); setStatut("tous"); setClient("tous"); setEcheance("toutes"); }}
              className="flex items-center gap-1 rounded px-2 py-1.5 text-xs text-orchidee-600 hover:bg-ciel-50"
            >
              <X size={13} /> Réinitialiser
            </button>
          )}
        </div>

        {filtreActif && (
          <p className="mt-2.5 border-t border-ciel-100 pt-2.5 text-xs text-acier">
            {liste.length} contrat{liste.length > 1 ? "s" : ""} sur {d.contrats.length} ·
            valeur cumulée <Money cdf={valeur} size="sm" tone="text-navy-900" />
          </p>
        )}
      </div>

      {d.clients.length === 0 ? (
        <Empty icon={Users} titre="Ajoutez d'abord un client." />
      ) : liste.length === 0 ? (
        <Empty icon={ScrollText} titre={filtreActif ? "Aucun contrat ne correspond à ces filtres." : "Aucun contrat."} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {liste.map((c) => {
            const finit = c.date_fin && c.date_fin <= dans45;
            return (
              <div key={c.id} className="rounded-xl bg-white p-4 shadow-carte ring-1 ring-ciel-100 transition-shadow hover:shadow-leve">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-acier">{c.reference}</p>
                    <p className="mt-1 truncate font-medium">{c.objet || "Sans objet"}</p>
                    <p className="truncate text-xs text-acier">{nomClient(c.client_id)}</p>
                  </div>
                  <div className="flex shrink-0">
                    <button onClick={() => setEdit(c)} className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={14} /></button>
                    <button onClick={() => ecrire(supabase.from("contrats").delete().eq("id", c.id))}
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between border-t border-ciel-100 pt-3">
                  <div className="text-xs text-acier">
                    <p>{dateFr(c.date_debut)} → {c.date_fin ? dateFr(c.date_fin) : "indéterminé"}</p>
                    <div className="mt-1 flex gap-2">
                      <Tag tone={c.statut === "actif" ? "ok" : "muted"}>{c.statut}</Tag>
                      {c.statut === "actif" && finit && <Tag tone="wait">Échéance proche</Tag>}
                    </div>
                  </div>
                  <span className="font-mono text-sm tabular-nums">
                    {fmt(c.montant, c.devise)} <span className="text-xs text-acier">{c.devise}</span>
                  </span>
                </div>

                <div className="mt-3">
                  <Fichier
                    dossier="contrats" base={c.id} chemin={c.pdf_path} nom={c.pdf_nom}
                    libelle="Joindre le contrat signé (PDF)"
                    onChange={(v) => ecrire(
                      supabase.from("contrats").update({ pdf_path: v.path, pdf_nom: v.nom }).eq("id", c.id))}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <FormSimple titre={edit.id ? "Modifier le contrat" : "Nouveau contrat"} v={edit} onClose={() => setEdit(null)} onSave={save}
          champs={[
            { k: "reference", l: "Référence", req: true },
            { k: "client_id", l: "Client", type: "select", options: d.clients.map((c) => ({ v: c.id, t: c.denomination })) },
            { k: "objet", l: "Objet" },
            { k: "date_debut", l: "Début", type: "date" },
            { k: "date_fin", l: "Fin", type: "date", hint: "Vide si durée indéterminée." },
            { k: "montant", l: "Montant", type: "number" },
            { k: "devise", l: "Devise", type: "select", options: [{ v: "USD", t: "USD" }, { v: "CDF", t: "CDF" }] },
            { k: "statut", l: "Statut", type: "select",
              options: ["actif", "suspendu", "termine", "resilie"].map((s) => ({ v: s, t: s })) },
          ]} />
      )}
    </div>
  );
}


/* ===================================================================== ÉQUIPE */

function Equipe({ d, peutEcrire, peutVoirArgent, ecrire, supabase }: P) {
  const [edit, setEdit] = useState<Partial<Employe> | null>(null);
  // Pas de matricule ici : la base le génère (séquence + défaut AT-00X).
  // Le calculer côté client, c'est se garantir un doublon le jour où deux
  // personnes créent une fiche au même moment.
  const vide = () => ({
    nom: "", poste: "", job_description: "",
    email: "", phone: "", date_embauche: today(), salaire: 0, devise: "USD" as Devise, actif: true,
  });

  const masse = d.employes.filter((e) => e.actif).reduce((s, e) => s + toCdf(e.salaire, e.devise, d.taux), 0);

  const save = async (x: Partial<Employe>) => {
    const { id, ...c } = x;
    const champs = { ...c, salaire: Number(c.salaire) };
    const ok = id
      ? await ecrire(supabase.from("employes").update(champs).eq("id", id))
      : await ecrire(supabase.from("employes").insert(champs));
    if (ok) setEdit(null);
  };

  return (
    <div className="space-y-6">
      <Titre action={peutEcrire && <Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter</Btn>}>
        Équipe
      </Titre>
      {peutEcrire && (
        <p className="-mt-4 text-sm text-acier">
          Masse salariale mensuelle : <Money cdf={masse} size="sm" tone="text-navy-900" />
        </p>
      )}

      {d.employes.length === 0 ? (
        <Empty icon={UserCog} titre={peutEcrire ? "Personne pour l'instant." : "Les fiches de paie ne sont visibles que par la direction et la finance."} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.employes.map((e) => (
            <div key={e.id} className="rounded-xl bg-white p-4 shadow-carte ring-1 ring-ciel-100 transition-shadow hover:shadow-leve">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-acier">{e.matricule}</p>
                  <p className="mt-1 truncate font-medium">{e.nom}</p>
                  <p className="truncate text-xs text-acier">{e.poste}</p>
                  {e.job_description && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-ciel-300">{e.job_description}</p>
                  )}
                </div>
                {peutEcrire && (
                  <div className="flex shrink-0">
                    <button onClick={() => setEdit(e)} className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={14} /></button>
                    <button onClick={() => ecrire(supabase.from("employes").delete().eq("id", e.id))}
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-end justify-between border-t border-ciel-100 pt-3">
                <div>
                  <p className="text-xs text-acier">Depuis {dateFr(e.date_embauche)}</p>
                  {!e.actif && <Tag>Inactif</Tag>}
                </div>
                {/* Le salaire ne s'affiche qu'à qui a le droit de voir l'argent.
                    La RLS le protège déjà en base ; on évite en plus de tenter
                    de l'afficher. */}
                {peutVoirArgent && (
                  <span className="font-mono text-sm tabular-nums">
                    {fmt(e.salaire, e.devise)} <span className="text-xs text-acier">{e.devise}</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {edit && (
        <FormSimple titre={edit.id ? "Modifier" : "Nouveau membre"} v={edit} onClose={() => setEdit(null)} onSave={save}
          champs={[
            ...(edit.id
              ? [{ k: "matricule", l: "Matricule", disabled: true, hint: "Généré par la base. Non modifiable." }]
              : []),
            { k: "nom", l: "Nom complet", req: true },
            { k: "poste", l: "Poste", req: true },
            { k: "job_description", l: "Description de poste", type: "textarea" as const,
              hint: "Ce que la personne fait vraiment. Servira de base au contrat de travail." },
            { k: "date_embauche", l: "Date d'embauche", type: "date" as const },
            { k: "email", l: "Email", type: "email" as const },
            { k: "phone", l: "Téléphone" },
            { k: "salaire", l: "Salaire mensuel", type: "number" as const },
            { k: "devise", l: "Devise", type: "select" as const, options: [{ v: "USD", t: "USD" }, { v: "CDF", t: "CDF" }] },
          ]} />
      )}
    </div>
  );
}

/* ==================================================================== PROJETS */

function Projets({ d, ecrire, supabase }: P) {
  const [edit, setEdit] = useState<Partial<Projet> | null>(null);
  const nomClient = (id: string | null) => d.clients.find((c) => c.id === id)?.denomination ?? "Interne";

  const vide = (): Partial<Projet> => ({
    nom: "", client_id: "", description: "", url: "", statut: "en cours",
    echeance: "", responsables: [],
  });

  const save = async (x: Partial<Projet>) => {
    const { id, ...c } = x;
    const champs = {
      ...c,
      client_id: c.client_id || null,
      echeance: c.echeance || null,
      url: c.url || null,
      // On ne garde que les lignes réellement remplies : deux responsables vides
      // en base, ce sont deux lignes de bruit à filtrer partout ensuite.
      responsables: (c.responsables ?? []).filter((r) => r.nom.trim()),
    };
    const ok = id
      ? await ecrire(supabase.from("projets").update(champs).eq("id", id))
      : await ecrire(supabase.from("projets").insert(champs));
    if (ok) setEdit(null);
  };

  return (
    <div className="space-y-6">
      <Titre action={<Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter un projet</Btn>}>
        Projets
      </Titre>

      {d.projets.length === 0 ? (
        <Empty icon={Boxes} titre="Aucun projet."
          action={<Btn variant="primary" onClick={() => setEdit(vide())}><Plus size={15} /> Ajouter un projet</Btn>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.projets.map((p) => {
            const enRetard = p.echeance && p.echeance < today() && p.statut !== "livre";
            return (
              <div key={p.id} className="flex flex-col rounded-xl bg-white p-4 shadow-carte ring-1 ring-ciel-100 transition-shadow hover:shadow-leve">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.nom}</p>
                    <p className="truncate text-xs text-acier">{nomClient(p.client_id)}</p>
                  </div>
                  <div className="flex shrink-0">
                    <button onClick={() => setEdit(p)} className="rounded p-1.5 text-acier hover:bg-ciel-100"><Pencil size={14} /></button>
                    <button onClick={() => ecrire(supabase.from("projets").delete().eq("id", p.id))}
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                  </div>
                </div>

                {p.description && <p className="mt-2 line-clamp-2 text-xs text-acier">{p.description}</p>}

                {(p.responsables ?? []).length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {p.responsables.map((r, i) => (
                      <li key={i} className="flex items-center gap-2 text-xs">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ciel-100 font-mono text-[9px] text-navy-900">
                          {r.nom.split(" ").map((m) => m[0]).slice(0, 2).join("")}
                        </span>
                        <span className="truncate font-medium">{r.nom}</span>
                        {r.role && <span className="truncate text-ciel-300">· {r.role}</span>}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ciel-100 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Tag tone={p.statut === "livre" ? "ok" : p.statut === "en cours" ? "wait" : "muted"}>{p.statut}</Tag>
                    {enRetard && <Tag tone="late">Échéance dépassée</Tag>}
                  </div>
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noreferrer"
                      className="flex items-center gap-1 text-xs text-acier underline hover:text-navy-900">
                      <ExternalLink size={12} /> Ouvrir
                    </a>
                  )}
                </div>
                {p.echeance && (
                  <p className={`mt-1.5 text-xs ${enRetard ? "text-red-600" : "text-ciel-300"}`}>
                    Échéance : {dateFr(p.echeance)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {edit && <FormProjet v={edit} clients={d.clients} employes={d.employes}
        onSave={save} onClose={() => setEdit(null)} />}
    </div>
  );
}

function FormProjet({
  v: init, clients, employes, onSave, onClose,
}: {
  v: Partial<Projet>; clients: Client[]; employes: Employe[];
  onSave: (v: Partial<Projet>) => void; onClose: () => void;
}) {
  const [v, setV] = useState<Partial<Projet>>({ ...init, responsables: init.responsables ?? [] });
  const [err, setErr] = useState("");
  const maj = (k: keyof Projet) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV({ ...v, [k]: e.target.value });

  const resp = v.responsables ?? [];
  const majResp = (i: number, champ: keyof Responsable, val: string) => {
    const liste: Responsable[] = [...resp];
    while (liste.length <= i) liste.push({ employe_id: null, nom: "", role: "" });
    if (champ === "employe_id") {
      // Le nom est recopié : si la personne quitte l'entreprise et que sa fiche
      // disparaît, l'historique du projet reste lisible.
      const e = employes.find((x) => x.id === val);
      liste[i] = { ...liste[i], employe_id: val || null, nom: e?.nom ?? "" };
    } else {
      liste[i] = { ...liste[i], [champ]: val };
    }
    setV({ ...v, responsables: liste });
  };

  const valider = () => {
    if (!v.nom?.trim()) return setErr("Le nom du projet est obligatoire.");
    if (v.url && !/^https?:\/\//i.test(v.url)) return setErr("Le lien doit commencer par http:// ou https://");
    onSave(v);
  };

  return (
    <Modal title={v.id ? "Modifier le projet" : "Nouveau projet"} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom"><Input value={v.nom ?? ""} onChange={maj("nom")} placeholder="Mpangi_Pharma" /></Field>
          <Field label="Client">
            <Select value={v.client_id ?? ""} onChange={maj("client_id")}>
              <option value="">Interne</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.denomination}</option>)}
            </Select>
          </Field>
        </div>

        <Field label="Description">
          <textarea rows={3} value={v.description ?? ""} onChange={maj("description")}
            placeholder="Ce que fait le projet, pour qui, et ce qui reste à livrer."
            className={inputCls} />
        </Field>

        {/* Responsables : deux au plus. Au-delà, plus personne n'est responsable. */}
        <div>
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-acier">
            Responsables
          </span>
          <p className="mb-2 text-xs text-ciel-300">
            Deux au maximum. Au-delà, plus personne ne l'est vraiment.
          </p>
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="flex gap-2">
                <select
                  value={resp[i]?.employe_id ?? ""} onChange={(e) => majResp(i, "employe_id", e.target.value)}
                  className={`${inputCls} flex-1`}
                >
                  <option value="">{i === 0 ? "— Responsable principal —" : "— Second responsable (facultatif) —"}</option>
                  {employes.filter((e) => e.actif).map((e) => (
                    <option key={e.id} value={e.id}>{e.nom}{e.poste ? ` — ${e.poste}` : ""}</option>
                  ))}
                </select>
                <input
                  value={resp[i]?.role ?? ""} onChange={(e) => majResp(i, "role", e.target.value)}
                  placeholder={i === 0 ? "Chef de projet" : "Développeur"}
                  className={`${inputCls} w-44`}
                />
              </div>
            ))}
          </div>
          {employes.filter((e) => e.actif).length === 0 && (
            <p className="mt-1 text-xs text-amber-600">
              Aucun membre actif dans l'équipe : ajoutez-en un pour pouvoir désigner un responsable.
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Statut">
            <Select value={v.statut} onChange={maj("statut")}>
              {["cadrage", "en cours", "livre", "maintenance", "en pause"].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Échéance" hint="Vide si pas de date cible.">
            <Input type="date" value={v.echeance ?? ""} onChange={maj("echeance")} />
          </Field>
          <Field label="Lien" hint="Si le projet est un site en ligne.">
            <Input value={v.url ?? ""} onChange={maj("url")} placeholder="https://…" />
          </Field>
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}

        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" onClick={valider}>Enregistrer</Btn>
        </div>
      </div>
    </Modal>
  );
}


/* ================================================================ PARAMÈTRES */

function Parametres({ d, profil, ecrire, supabase }: P) {
  const entreprise = useEntreprise();
  const SOCIETE = entreprises[entreprise];
  const peutEcrire = profil.role === "admin";
  const [tauxEur, setTauxEur] = useState(d.tauxEur);
  const [erreurTaux, setErreurTaux] = useState("");
  const [taux, setTaux] = useState(d.taux);
  const [ok, setOk] = useState(false);

  return (
    <div className="max-w-2xl space-y-8">
      <Titre>Paramètres</Titre>

      <section className="rounded-lg bg-white p-5 ring-1 ring-ciel-100">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Building2 size={15} className="text-acier" /> Société</h2>
        <dl className="mt-4 space-y-2 text-sm">
          {[["Dénomination", SOCIETE.denomination], ["RCCM", SOCIETE.rccm], ["Id. Nat.", SOCIETE.idNat],
            ["Numéro Impôt", SOCIETE.nif], ["Siège", SOCIETE.siege], ["Ville", SOCIETE.ville]].map(([k, v]) => (
            <div key={k} className="flex gap-4">
              <dt className="w-32 shrink-0 text-acier">{k}</dt>
              <dd className="font-mono text-xs">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Capital et siège divergent entre les statuts et le RCCM. À régulariser avant d'imprimer quoi que ce soit d'officiel.
        </p>
      </section>

      <section className="rounded-lg bg-white p-5 ring-1 ring-ciel-100">
        <h2 className="text-sm font-semibold">Taux de change</h2>
        <p className="mt-1 text-xs text-acier">
          Proposé par défaut aux nouvelles opérations. Chaque facture et chaque dépense garde le taux de sa propre
          date : le modifier ici ne réécrit pas le passé.
        </p>
        <div className="mt-4 flex items-end gap-3">
          <Field label="1 USD en FC">
            <Input type="number" min="0.0001" step="any" value={taux || ""} onChange={(e) => setTaux(Number(e.target.value))} disabled={!peutEcrire} />
          </Field>
          <Field label="1 EUR en FC">
            <Input type="number" min="0.0001" step="any" value={tauxEur || ""} onChange={(e) => setTauxEur(Number(e.target.value))} disabled={!peutEcrire} />
          </Field>
          {peutEcrire && (
            <Btn variant="primary" onClick={async () => {
              setErreurTaux("");
              if (!Number.isFinite(taux) || taux <= 0 || !Number.isFinite(tauxEur) || tauxEur < 0) {
                setErreurTaux("Indiquez des taux valides en FC.");
                return;
              }
              if (await ecrire(supabase.from("parametres").upsert([
                { entreprise, cle: "taux_usd_cdf", valeur: taux },
                { entreprise, cle: "taux_eur_cdf", valeur: tauxEur },
              ], { onConflict: "entreprise,cle" }))) {
                setOk(true); setTimeout(() => setOk(false), 2000);
              }
            }}>
              {ok ? <><Check size={15} /> Enregistré</> : "Enregistrer"}
            </Btn>
          )}
        </div>
        {erreurTaux && <p role="alert" className="mt-2 text-sm text-red-700">{erreurTaux}</p>}
      </section>
    </div>
  );
}

/* ====================================================================== ADMIN */

type ActionCompte = "identite" | "mot_de_passe" | "role" | "entreprise" | "archiver" | "restaurer" | "supprimer";

const libellesCompte: Record<ActionCompte, string> = {
  identite: "Modifier",
  mot_de_passe: "Modifier le mot de passe",
  role: "Modifier le rôle",
  entreprise: "Modifier l’entreprise",
  archiver: "Archiver",
  restaurer: "Restaurer",
  supprimer: "Supprimer",
};

type IdentiteCompte = { full_name: string; email: string; poste: string; telephone: string };

const identiteCompte = (p: Profile): IdentiteCompte => ({
  full_name: p.full_name, email: p.email, poste: p.poste ?? "", telephone: p.telephone ?? "",
});

function ChampsIdentite({ valeur, changer }: { valeur: IdentiteCompte; changer: (v: IdentiteCompte) => void }) {
  return (
    <>
      <Field label="Nom complet">
        <Input required maxLength={120} value={valeur.full_name} onChange={(e) => changer({ ...valeur, full_name: e.target.value })} />
      </Field>
      <Field label="Adresse email">
        <Input required type="email" maxLength={254} value={valeur.email} onChange={(e) => changer({ ...valeur, email: e.target.value })} />
      </Field>
      <Field label="Poste">
        <Input maxLength={120} value={valeur.poste} onChange={(e) => changer({ ...valeur, poste: e.target.value })} />
      </Field>
      <Field label="Téléphone">
        <Input type="tel" maxLength={40} value={valeur.telephone} onChange={(e) => changer({ ...valeur, telephone: e.target.value })} />
      </Field>
    </>
  );
}

function Admin({ d, profil, charger }: P) {
  const entreprise = useEntreprise();
  const [ouvert, setOuvert] = useState(false);
  const [action, setAction] = useState<{ cible: Profile; type: ActionCompte } | null>(null);
  const [archives, setArchives] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const appel = async (method: "POST" | "PATCH" | "DELETE", body: object) => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      const r = await fetch("/api/admin/users", {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, entreprise }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.erreur ?? "L’action a échoué."); return false; }
      await charger();
      return true;
    } catch {
      setErr("Le serveur est indisponible. Réessayez.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const ouvrirAction = (cible: Profile, type: ActionCompte) => {
    setErr(""); setMsg(""); setAction({ cible, type });
  };
  const affiches = d.profiles.filter((p) => !!p.archive_le === archives);

  return (
    <div className="space-y-6">
      <Titre action={<Btn variant="primary" disabled={busy} onClick={() => { setErr(""); setOuvert(true); }}><Plus size={15} /> Créer un compte</Btn>}>
        Utilisateurs · {entreprises[entreprise].nom}
      </Titre>

      <div className="flex flex-wrap gap-2" aria-label="État des comptes">
        <Btn variant={!archives ? "primary" : "ghost"} onClick={() => setArchives(false)}>Comptes</Btn>
        <Btn variant={archives ? "primary" : "ghost"} onClick={() => setArchives(true)}>Archives</Btn>
      </div>
      {err && !action && !ouvert && <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}
      {msg && <p role="status" className="rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow-carte ring-1 ring-ciel-100">
        <table className="w-full min-w-[790px] text-sm">
          <thead className="border-b border-ciel-100 text-left text-xs uppercase tracking-wide text-acier">
            <tr>
              {["Nom", "Adresse email", "Rôle", "Entreprise", "État", "Actions"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-ciel-100">
            {affiches.map((p) => {
              const gerable = p.id !== profil.id && !p.super_admin && (!p.acces_deux || profil.super_admin);
              const actions: ActionCompte[] = archives
                ? ["restaurer", "supprimer"]
                : ["identite", "mot_de_passe", "role",
                    ...(profil.super_admin ? ["entreprise" as const] : []),
                    p.is_active ? "archiver" : "restaurer", "supprimer"];
              return (
                <tr key={p.id} className="hover:bg-ciel-50">
                  <td className="px-4 py-3">
                    {p.full_name}
                    {p.id === profil.id && <span className="ml-2 text-xs text-acier">(vous)</span>}
                    {p.poste && <p className="text-xs text-acier">{p.poste}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{p.email}</td>
                  <td className="px-4 py-3">{p.super_admin ? "Super admin" : p.role}</td>
                  <td className="px-4 py-3">{p.super_admin || p.acces_deux ? "Les deux" : entreprises[p.entreprise].nom}</td>
                  <td className="px-4 py-3">
                    <Tag tone={p.is_active ? "ok" : "muted"}>{p.archive_le ? "Archivé" : p.is_active ? "Actif" : "Désactivé"}</Tag>
                  </td>
                  <td className="px-4 py-3">
                    {gerable && <div className="flex max-w-md flex-wrap gap-1">
                      {actions.map((type) => (
                        <Btn key={type} variant={type === "supprimer" ? "danger" : "ghost"}
                          className="!px-2 !py-1 !text-xs" disabled={busy} onClick={() => ouvrirAction(p, type)}>{libellesCompte[type]}</Btn>
                      ))}
                    </div>}
                  </td>
                </tr>
              );
            })}
            {!affiches.length && <tr><td colSpan={6} className="p-5 text-center text-acier">{archives ? "Aucun compte archivé." : "Aucun compte."}</td></tr>}
          </tbody>
        </table>
      </div>

      {action && <FormActionCompte
        key={`${action.cible.id}/${action.type}`} {...action} busy={busy} erreur={err}
        onClose={() => { if (!busy) { setAction(null); setErr(""); } }}
        onSave={async (champs) => {
          const type = action.type;
          if (await appel(type === "supprimer" ? "DELETE" : "PATCH", { id: action.cible.id, action: type, ...champs })) {
            setAction(null);
            setMsg(type === "supprimer" ? "Compte supprimé." : type === "archiver" ? "Compte archivé." : type === "restaurer" ? "Compte restauré." : "Compte mis à jour.");
          }
        }}
      />}

      {ouvert && (
        <FormCompte erreur={err} busy={busy}
          onClose={() => { if (!busy) { setOuvert(false); setErr(""); } }}
          onSave={async (v) => {
            if (await appel("POST", v)) {
              setOuvert(false);
              setMsg(`Compte créé pour ${v.email} dans ${entreprises[entreprise].nom}.`);
            }
          }}
        />
      )}
    </div>
  );
}

function FormActionCompte({ cible, type, busy, erreur, onClose, onSave }: {
  cible: Profile; type: ActionCompte; busy: boolean; erreur: string;
  onClose: () => void; onSave: (v: object) => void;
}) {
  const [identite, setIdentite] = useState(() => identiteCompte(cible));
  const [role, setRole] = useState(cible.role);
  const [affectation, setAffectation] = useState(cible.acces_deux ? "les_deux" : cible.entreprise);
  const [password, setPassword] = useState("");
  const [confirme, setConfirme] = useState("");
  const [validation, setValidation] = useState("");

  return (
    <Modal title={`${libellesCompte[type]} · ${cible.full_name}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        setValidation("");
        if (type === "mot_de_passe" && password !== confirme) {
          setValidation("Les mots de passe doivent correspondre.");
          return;
        }
        const donnees = type === "identite" ? identite : type === "role" ? { role }
          : type === "entreprise" ? { affectation } : type === "mot_de_passe" ? { password } : {};
        onSave(donnees);
      }}>
        {type === "identite" && <ChampsIdentite valeur={identite} changer={setIdentite} />}
        {type === "role" && <Field label="Rôle">
          <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="membre">Membre</option><option value="finance">Finance</option><option value="admin">Admin</option>
          </Select>
        </Field>}
        {type === "entreprise" && <Field label="Entreprises accessibles" hint="Le rôle s’applique à chaque entreprise attribuée.">
          <Select value={affectation} onChange={(e) => setAffectation(e.target.value)}>
            <option value="aksantic">Aksantic Tech</option><option value="imara">Imara Invest</option><option value="les_deux">Les deux entreprises</option>
          </Select>
        </Field>}
        {type === "mot_de_passe" && <>
          <Field label="Nouveau mot de passe" hint="10 caractères minimum.">
            <Input required type="password" minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirmer le mot de passe">
            <Input required type="password" minLength={10} autoComplete="new-password" value={confirme} onChange={(e) => setConfirme(e.target.value)} />
          </Field>
        </>}
        {type === "archiver" && <p className="text-sm text-acier">L’accès sera coupé. Vous pourrez réactiver le compte depuis Archives.</p>}
        {type === "restaurer" && <p className="text-sm text-acier">Le compte retrouvera l’accès aux entreprises qui lui sont attribuées.</p>}
        {type === "supprimer" && <p className="text-sm text-red-700">L’identifiant de connexion sera supprimé définitivement. Les opérations commerciales seront conservées.</p>}
        {(validation || erreur) && <p role="alert" className="text-sm text-red-700">{validation || erreur}</p>}
        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose} disabled={busy}>Annuler</Btn>
          <Btn type="submit" disabled={busy} variant={type === "supprimer" ? "danger" : "primary"}>
            {["archiver", "restaurer", "supprimer"].includes(type) ? libellesCompte[type] : "Enregistrer"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

function FormCompte({
  onSave, onClose, erreur, busy,
}: { onSave: (v: IdentiteCompte & { role: Role; password: string }) => void; onClose: () => void; erreur: string; busy: boolean }) {
  const genere = () => {
    const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => alphabet[b % alphabet.length]).join("") + "!7";
  };
  const [v, setV] = useState(() => ({
    email: "", full_name: "", poste: "", telephone: "", role: "membre" as Role, password: genere(),
  }));

  return (
    <Modal title="Créer un compte" onClose={onClose}>
      <div className="space-y-4">
        <ChampsIdentite valeur={v} changer={(valeur) => setV({ ...v, ...valeur })} />
        <Field label="Rôle">
          <Select value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>
            <option value="membre">membre</option>
            <option value="finance">finance</option>
            <option value="admin">admin</option>
          </Select>
        </Field>
        <Field label="Mot de passe provisoire" hint="Généré aléatoirement. Transmettez-le de vive voix.">
          <div className="flex gap-2">
            <Input value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} className="font-mono" />
            <Btn onClick={() => setV({ ...v, password: genere() })}>Regénérer</Btn>
          </div>
        </Field>
        {erreur && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" disabled={busy} onClick={() => onSave(v)}>Créer le compte</Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ======================================================== FORMULAIRE GÉNÉRIQUE */

/* ================================================================ MON COMPTE */

function MonCompte({ profil, supabase, charger }: P) {
  const [identite, setIdentite] = useState<IdentiteCompte | null>(null);
  const [erreurIdentite, setErreurIdentite] = useState("");
  const [identiteEnCours, setIdentiteEnCours] = useState(false);
  const [confirmationIdentite, setConfirmationIdentite] = useState("");
  const modifierIdentite = async (valeur: IdentiteCompte) => {
    setIdentiteEnCours(true); setErreurIdentite(""); setConfirmationIdentite("");
    const email = valeur.email.trim().toLowerCase();
    const demandeEmail = email !== profil.email;
    try {
      const { data, error } = await supabase.auth.updateUser({
        ...(demandeEmail ? { email } : {}),
        data: { full_name: valeur.full_name.trim(), poste: valeur.poste.trim(), telephone: valeur.telephone.trim() },
      });
      if (error) { setErreurIdentite(error.message); return; }
      await charger();
      setIdentite(null);
      setConfirmationIdentite(demandeEmail && data.user?.email !== email
        ? "Profil enregistré. Confirmez le changement d’adresse par email."
        : "Profil enregistré.");
    } catch {
      setErreurIdentite("Le serveur est indisponible. Réessayez.");
    } finally {
      setIdentiteEnCours(false);
    }
  };
  const [mdp, setMdp] = useState("");
  const [confirme, setConfirme] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const changer = async () => {
    setErr(""); setMsg("");
    if (mdp.length < 10) return setErr("Le mot de passe doit faire au moins 10 caractères.");
    if (mdp !== confirme) return setErr("Les deux mots de passe ne correspondent pas.");

    setBusy(true);
    try {
      // updateUser agit sur le compte connecté : chacun change LE SIEN, sans
      // passer par un administrateur. La route admin, elle, sert à changer
      // celui des AUTRES.
      const { error } = await supabase.auth.updateUser({ password: mdp });
      if (error) { setErr(error.message); return; }
      setMsg("Mot de passe changé. Il sera demandé à votre prochaine connexion.");
      setMdp(""); setConfirme("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg space-y-6">
      <Titre action={<Btn onClick={() => { setErreurIdentite(""); setIdentite(identiteCompte(profil)); }}>
        Modifier le profil
      </Btn>}>Mon compte</Titre>
      {confirmationIdentite && <p role="status" className="rounded bg-emerald-50 p-3 text-sm text-emerald-800">{confirmationIdentite}</p>}
      {identite && <Modal title="Modifier le profil" onClose={() => { if (!identiteEnCours) setIdentite(null); }}>
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!identite.full_name.trim()) { setErreurIdentite("Renseignez votre nom."); return; }
          if (!identiteEnCours) modifierIdentite(identite);
        }}>
          <ChampsIdentite valeur={identite} changer={setIdentite} />
          {erreurIdentite && <p role="alert" className="text-sm text-red-700">{erreurIdentite}</p>}
          <div className="flex justify-end gap-2">
            <Btn onClick={() => setIdentite(null)} disabled={identiteEnCours}>Annuler</Btn>
            <Btn type="submit" variant="primary" disabled={identiteEnCours}>Enregistrer</Btn>
          </div>
        </form>
      </Modal>}

      <section className="rounded-xl bg-white p-5 shadow-carte ring-1 ring-ciel-100">
        <h2 className="text-sm font-semibold">Identité</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex gap-4"><dt className="w-28 shrink-0 text-acier">Nom</dt><dd>{profil.full_name}</dd></div>
          <div className="flex gap-4"><dt className="w-28 shrink-0 text-acier">Email</dt><dd className="font-mono text-xs">{profil.email}</dd></div>
          <div className="flex gap-4"><dt className="w-28 shrink-0 text-acier">Poste</dt><dd>{profil.poste || "—"}</dd></div>
          <div className="flex gap-4"><dt className="w-28 shrink-0 text-acier">Téléphone</dt><dd>{profil.telephone || "—"}</dd></div>
          <div className="flex gap-4"><dt className="w-28 shrink-0 text-acier">Rôle</dt><dd><Tag>{profil.super_admin ? "Super admin" : profil.role}</Tag></dd></div>
        </dl>
      </section>

      <section className="rounded-xl bg-white p-5 shadow-carte ring-1 ring-ciel-100">
        <h2 className="text-sm font-semibold">Changer mon mot de passe</h2>
        <div className="mt-4 space-y-4">
          <Field label="Nouveau mot de passe" hint="10 caractères minimum.">
            <Input type="password" value={mdp} autoComplete="new-password"
              onChange={(e) => setMdp(e.target.value)} />
          </Field>
          <Field label="Confirmer">
            <Input type="password" value={confirme} autoComplete="new-password"
              onChange={(e) => setConfirme(e.target.value)} />
          </Field>

          {err && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          {msg && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}

          <Btn variant="primary" onClick={changer} disabled={busy}>
            {busy ? "Enregistrement…" : "Changer le mot de passe"}
          </Btn>
        </div>
      </section>
    </div>
  );
}

type Champ = {
  k: string; l: string; req?: boolean; hint?: string; disabled?: boolean;
  type?: "text" | "email" | "number" | "date" | "select" | "textarea";
  options?: { v: string; t: string }[];
};

function FormSimple<T extends Record<string, unknown>>({
  titre, v: init, champs, onSave, onClose,
}: { titre: string; v: T; champs: Champ[]; onSave: (v: T) => void; onClose: () => void }) {
  const [v, setV] = useState<T>(init);
  const [err, setErr] = useState("");

  const valider = () => {
    const manque = champs.filter((c) => c.req && !String(v[c.k] ?? "").trim());
    if (manque.length) return setErr(`Renseignez : ${manque.map((c) => c.l).join(", ")}`);
    onSave(v);
  };

  return (
    <Modal title={titre} onClose={onClose}>
      <div className="space-y-4">
        {champs.map((c) => (
          <Field key={c.k} label={c.l} hint={c.hint}>
            {c.type === "select" ? (
              <Select value={String(v[c.k] ?? "")} disabled={c.disabled}
                onChange={(e) => setV({ ...v, [c.k]: e.target.value } as T)}>
                {c.options!.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
              </Select>
            ) : c.type === "textarea" ? (
              <textarea
                rows={3} value={String(v[c.k] ?? "")} disabled={c.disabled}
                onChange={(e) => setV({ ...v, [c.k]: e.target.value } as T)}
                className={inputCls}
              />
            ) : (
              <Input type={c.type ?? "text"} value={String(v[c.k] ?? "")} disabled={c.disabled}
                onChange={(e) => setV({ ...v, [c.k]: e.target.value } as T)} />
            )}
          </Field>
        ))}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 border-t border-ciel-100 pt-4">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" onClick={valider}>Enregistrer</Btn>
        </div>
      </div>
    </Modal>
  );
}
