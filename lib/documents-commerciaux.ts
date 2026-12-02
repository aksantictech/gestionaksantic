import { chargerMarques, reserveAuxDocumentsReels, typesMarque, type Marques } from "./marques-documents";
import { entreprises, type Entreprise } from "./entreprises";
import { dateFr, fmt, fmtTaux, payeCdf, toCdf, totalFacture } from "./money";
import type { Client, Devise, Facture, Paiement } from "./types";
import logoAksantic from "@/components/apercu-marque-blanc.png";

export type Proforma = Pick<Facture, "id" | "numero" | "client_id" | "objet" | "date" | "echeance" | "devise" | "taux" | "lignes">;

export type CompteBancaire = {
  id: string;
  banque: string;
  agence: string;
  titulaire: string;
  devise: Devise;
  compte: string;
  rib: string;
  iban: string;
  swift: string;
};

const montant = (n: number, devise: Devise) =>
  `${fmt(n, devise).replace(/[\u00a0\u202f]/g, " ")} ${devise}`;

export async function telechargerDocument(
  entreprise: Entreprise, document: Proforma, client: Client | undefined,
  options: { proforma: true; comptes: CompteBancaire[] } | { proforma: false; paiements: Paiement[]; statut: Facture["statut"] },
  marquesDisponibles?: Marques,
) {
  const logo = entreprise === "imara" ? "/imara-invest.png" : logoAksantic.src;
  const [{ jsPDF }, reponse] = await Promise.all([import("jspdf"), fetch(logo)]);
  if (!reponse.ok) throw new Error("Le logo de l’entreprise est indisponible.");
  const image = new Uint8Array(await reponse.arrayBuffer());
  const pdf = new jsPDF({ compress: true });
  const societe = entreprises[entreprise];
  const couleur = entreprise === "imara" ? "#087957" : "#233b68";
  const type = options.proforma ? "Facture proforma" : "Facture";
  const total = totalFacture(document);
  let y = 52;

  const bloc = (intitule: string, lignes: string[]) => {
    const texte: string[] = pdf.splitTextToSize(lignes.join("\n"), 174);
    espace(10 + texte.length * 5);
    pdf.setFont("helvetica", "bold").setFontSize(11).setTextColor(couleur).text(intitule, 18, y);
    y += 6;
    pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor("#20304c");
    for (const ligne of texte) {
      espace(6);
      pdf.text(ligne, 18, y);
      y += 5;
    }
    y += 5;
  };
  const espace = (hauteur: number) => {
    if (y + Math.min(hauteur, 250) <= 278) return;
    pdf.addPage();
    pdf.setFont("helvetica", "bold").setFontSize(10).setTextColor(couleur).text(`${type} · ${document.numero}`, 18, 15);
    y = 26;
  };

  pdf.addImage(image, "PNG", 17, 15, 23, 23);
  pdf.setFont("helvetica", "bold").setFontSize(20).setTextColor(couleur).text(type, 46, 26);
  pdf.setFontSize(11).text(document.numero, 192, 25, { align: "right" });
  pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor("#465875");
  const mention = options.proforma ? "Sans valeur fiscale" : options.statut === "brouillon"
    ? "Brouillon · Hors DEF" : options.statut === "annulee" ? "Annulée · Hors DEF" : "Document de gestion · Hors DEF";
  pdf.text(mention, 46, 34);
  pdf.text(dateFr(document.date), 192, 33, { align: "right" });
  pdf.setDrawColor("#dce6ee").line(18, 42, 192, 42);
  bloc("Émetteur", [
    societe.denomination, societe.siege, societe.ville,
    [societe.rccm && `RCCM ${societe.rccm}`, societe.nif && `NIF ${societe.nif}`].filter(Boolean).join("   "),
  ].filter(Boolean));
  bloc("Client", [client?.denomination ?? "—", client?.adresse ?? "", client?.nif ? `NIF ${client.nif}` : ""].filter(Boolean));
  bloc(options.proforma ? "Validité" : "Échéance", [dateFr(document.echeance)]);
  if (document.objet) bloc("Objet", [document.objet]);

  const entete = () => {
    pdf.setFillColor(couleur).roundedRect(17, y-5, 176, 8, 2, 2, "F");
    pdf.setFont("helvetica", "bold").setFontSize(9).setTextColor("#ffffff");
    pdf.text("Désignation", 20, y);
    pdf.text("Qté", 124, y, { align: "right" });
    pdf.text("Prix unitaire", 155, y, { align: "right" });
    pdf.text("Montant", 190, y, { align: "right" });
    y += 9;
  };
  espace(22);
  entete();
  for (const ligne of document.lignes) {
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor("#20304c");
    const texte: string[] = pdf.splitTextToSize(ligne.designation || "—", 93);
    if (y + 6 > 278) { espace(6); entete(); }
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor("#20304c");
    pdf.text(String(ligne.qte), 124, y, { align: "right" });
    pdf.text(montant(ligne.pu, document.devise), 155, y, { align: "right" });
    pdf.text(montant(ligne.pu * ligne.qte, document.devise), 190, y, { align: "right" });
    for (const segment of texte) {
      if (y + 5 > 278) { espace(5); entete(); }
      pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor("#20304c").text(segment, 20, y);
      y += 5;
    }
    y += 3;
  }

  espace(16);
  pdf.setDrawColor("#dce6ee").line(18, y, 192, y);
  y += 8;
  pdf.setFont("helvetica", "bold").setFontSize(12).setTextColor(couleur);
  pdf.text("Total", 139, y, { align: "right" });
  pdf.text(montant(total, document.devise), 192, y, { align: "right" });
  y += 13;
  if (document.devise !== "CDF") {
    bloc("Contre-valeur", [
      `1 ${document.devise} = ${fmtTaux(document.taux).replace(/[\u00a0\u202f]/g, " ")} CDF`,
      montant(toCdf(total, document.devise, document.taux), "CDF"),
    ]);
  }

  if (options.proforma) {
    for (const compte of options.comptes.filter((c) => c.devise === document.devise)) {
      bloc("Coordonnées de paiement", [
        `${compte.banque}${compte.agence ? ` · ${compte.agence}` : ""} (${compte.devise})`,
        `Titulaire : ${compte.titulaire}`,
        compte.compte && `N° de compte : ${compte.compte}`,
        compte.rib && `RIB : ${compte.rib}`,
        compte.iban && `IBAN : ${compte.iban}`,
        compte.swift && `SWIFT/BIC : ${compte.swift}`,
      ].filter(Boolean));
    }
  } else if (options.paiements.length) {
    const paye = payeCdf(options.paiements);
    bloc("Encaissements", [
      `Réglé : ${montant(paye, "CDF")}`,
      `Reste dû : ${montant(Math.max(0, toCdf(total, document.devise, document.taux) - paye), "CDF")}`,
    ]);
  }
  if (reserveAuxDocumentsReels(document.numero) && (options.proforma || options.statut === "emise")) {
    const marques = marquesDisponibles ?? await chargerMarques(entreprise);
    const presentes = typesMarque.filter(({ id }) => marques[id]);
    if (presentes.length) espace(33);
    presentes.forEach(({ id, nom }, index) => {
      const image = marques[id]!;
      const { width, height } = pdf.getImageProperties(image);
      const echelle = Math.min(42 / width, 22 / height);
      const x = 102 + index * 47;
      pdf.setFont("helvetica", "bold").setFontSize(9).setTextColor(couleur).text(nom, x, y);
      pdf.addImage(image, image.startsWith("data:image/jpeg") ? "JPEG" : "PNG", x, y + 3, width * echelle, height * echelle);
    });
  }
  pdf.save(`${document.numero.replace(/[^\p{L}\p{N}._-]+/gu, "-")}.pdf`);
}
