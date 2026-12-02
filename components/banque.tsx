"use client";

import { useState } from "react";
import { devises, type Devise } from "@/lib/types";
import type { CompteBancaire } from "@/lib/documents-commerciaux";
import { Btn, Field, Input, Select } from "./ui";

const champs = [
  ["banque", "Banque"], ["agence", "Agence / code agence"], ["titulaire", "Titulaire"],
  ["compte", "Numéro de compte"], ["rib", "RIB (banque, agence, compte, clé)"],
  ["iban", "IBAN"], ["swift", "SWIFT / BIC"],
] as const;

export function CoordonneesBancaires({ comptes, modifiable, enregistrer }: {
  comptes: CompteBancaire[];
  modifiable: boolean;
  enregistrer: (comptes: CompteBancaire[]) => Promise<boolean>;
}) {
  const [liste, setListe] = useState(comptes);
  const [etat, setEtat] = useState("");
  const [busy, setBusy] = useState(false);
  const mettreAJour = (i: number, champs: Partial<CompteBancaire>) => {
    setEtat("");
    setListe((actuel) => actuel.map((c, rang) => rang === i ? { ...c, ...champs } : c));
  };

  return <div className="max-w-3xl space-y-5">
    <h1 className="font-display text-2xl font-extrabold tracking-tight">Coordonnées bancaires</h1>
    <p className="text-sm text-acier">Les proformas reprennent les comptes dans leur devise.</p>
    <form className="space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      if (busy || !modifiable) return;
      const valeurs = liste.map((c) => ({
        ...c, banque: c.banque.trim(), agence: c.agence.trim(), titulaire: c.titulaire.trim(),
        compte: c.compte.trim(), rib: c.rib.trim(), iban: c.iban.trim().toUpperCase(), swift: c.swift.trim().toUpperCase(),
      }));
      if (valeurs.some((c) => !c.banque || !c.titulaire || !(c.compte || c.rib || c.iban))) {
        setEtat("Renseignez la banque, le titulaire et un numéro de compte, RIB ou IBAN.");
        return;
      }
      setBusy(true);
      try {
        if (await enregistrer(valeurs)) { setListe(valeurs); setEtat("Coordonnées enregistrées."); }
      } finally { setBusy(false); }
    }}>
      {!liste.length && <p className="rounded-xl border border-ciel-100 bg-white p-4 text-sm text-acier">Aucun compte bancaire configuré.</p>}
      {liste.map((c, i) => <fieldset key={c.id} disabled={!modifiable || busy}
        className="rounded-xl border border-ciel-100 bg-white p-5 shadow-carte">
        <legend className="px-2 text-sm font-bold text-navy-900">{c.banque || "Nouveau compte"} · {c.devise}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {champs.map(([champ, libelle]) => <Field key={champ} label={libelle}>
            <Input required={champ === "banque" || champ === "titulaire"} maxLength={120}
              value={c[champ] ?? ""} onChange={(e) => mettreAJour(i, { [champ]: e.target.value })} />
          </Field>)}
          <Field label="Devise">
            <Select value={c.devise} onChange={(e) => mettreAJour(i, { devise: e.target.value as Devise })}>
              {devises.map(({code, libelle}) => <option key={code} value={code}>{libelle}</option>)}
            </Select>
          </Field>
        </div>
        {modifiable && <Btn variant="danger" className="mt-3" onClick={() => {
          setListe((v) => v.filter((x) => x.id !== c.id)); setEtat("");
        }}>Retirer le compte</Btn>}
      </fieldset>)}
      {etat && <p role="status" className="text-sm text-acier">{etat}</p>}
      {modifiable && <div className="flex flex-wrap gap-2">
        <Btn disabled={busy} onClick={() => setListe((v) => [...v, {
          id: crypto.randomUUID(), banque: "", agence: "", titulaire: "",
          devise: "CDF", compte: "", rib: "", iban: "", swift: "",
        }])}>Ajouter un compte</Btn>
        <Btn variant="primary" type="submit" disabled={busy}>Enregistrer</Btn>
      </div>}
    </form>
  </div>;
}
