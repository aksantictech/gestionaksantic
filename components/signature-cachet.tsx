"use client";

import { useEffect, useState } from "react";
import type { Entreprise } from "@/lib/entreprises";
import { chargerMarques, cheminMarque, deposerMarque, typesMarque, type Marques, type TypeMarque } from "@/lib/marques-documents";
import { supprimer } from "@/lib/storage";
import { Btn } from "./ui";

export function SignatureCachet({ entreprise }: { entreprise: Entreprise }) {
  const [images, setImages] = useState<Marques>({});
  const [enCours, setEnCours] = useState(true);
  const [erreur, setErreur] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    let actif = true;
    chargerMarques(entreprise).then(
      (v) => { if (actif) setImages(v); },
      (e: Error) => { if (actif) setErreur(e.message); },
    ).finally(() => { if (actif) setEnCours(false); });
    return () => { actif = false; };
  }, [entreprise]);

  const enregistrer = async (type: TypeMarque, fichier?: File) => {
    setEnCours(true); setErreur(""); setConfirmation("");
    try {
      if (fichier) await deposerMarque(entreprise, type, fichier);
      else await supprimer(cheminMarque(entreprise, type), entreprise);
      setImages(await chargerMarques(entreprise));
      setConfirmation(fichier ? "Image enregistrée." : "Image retirée.");
    } catch (e) { setErreur((e as Error).message); }
    finally { setEnCours(false); }
  };

  return <section className="max-w-3xl space-y-5">
    <h1 className="font-display text-2xl font-extrabold tracking-tight">Signature et cachet</h1>
    <p className="text-sm text-acier">Ajoutez les images utilisées sur les factures émises et les proformas de cette entreprise. Formats PNG ou JPEG, 3 Mo maximum par image.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {typesMarque.map(({ id, nom }) => <article key={id} className="space-y-3 rounded-xl bg-white p-4 shadow-carte ring-1 ring-ciel-100">
        <h2 className="font-semibold">{nom}</h2>
        <div className="grid h-32 place-items-center rounded-lg border border-ciel-100 bg-ciel-50 p-2">
          {images[id] ? <img src={images[id]} alt={nom} className="max-h-28 max-w-full object-contain" />
            : <span className="text-sm text-acier">Aucune image</span>}
        </div>
        <label className="block text-xs font-semibold text-acier">
          {images[id] ? "Remplacer" : "Ajouter"} · {nom}
          <input type="file" accept="image/png,image/jpeg" disabled={enCours}
            className="mt-1 block w-full text-sm file:mr-2 file:rounded-md file:border-0 file:bg-ciel-100 file:px-2 file:py-1 file:text-navy-900"
            onChange={(e) => {
              const fichier = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (fichier) enregistrer(id, fichier);
            }} />
        </label>
        {images[id] && <Btn variant="danger" disabled={enCours} onClick={() => enregistrer(id)}>Retirer</Btn>}
      </article>)}
    </div>
    {erreur && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
    {confirmation && <p role="status" className="text-sm text-emerald-700">{confirmation}</p>}
  </section>;
}
