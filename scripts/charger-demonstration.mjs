import { createClient } from "@supabase/supabase-js";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { fileURLToPath } from "node:url";

const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const url = new URL(NEXT_PUBLIC_SUPABASE_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Le jeu de démonstration nécessite un Supabase local.");
}
const supabase = createClient(url.href, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const entreprises = [
  {
    id: "aksantic", code: "AT", nom: "AKSANTIC TECH SARL", couleur: "#233b68",
    dossiers: [
      ["Atelier Alpha", "Audit du réseau informatique", 1, 150000, 1],
      ["Commerce Beta", "Maintenance de postes", 4, 42000, 0.5],
      ["Bureau Gamma", "Installation de points d’accès", 3, 78000, 0],
      ["Studio Delta", "Assistance technique", 2, 65000, 1],
      ["Agence Epsilon", "Configuration de sauvegardes", 2, 58000, 0],
    ],
  },
  {
    id: "imara", code: "IM", nom: "IMARA INVEST SARL", couleur: "#087957",
    dossiers: [
      ["Centre Kivu", "Formation bureautique", 5, 55000, 1],
      ["Projet Horizon", "Atelier de gestion de projet", 4, 85000, 0.5],
      ["École Atlas", "Installation d’un logiciel", 1, 235000, 0],
      ["Collectif Nova", "Accompagnement numérique", 3, 73000, 1],
      ["Cabinet Sillage", "Analyse des besoins métiers", 2, 96000, 0],
    ],
  },
];

const date = "2026-12-02";
const echeance = "2026-12-23";
const moyenPaiement = "Virement bancaire";
const baseId = (societe, type, rang) =>
  `de000000-0000-4000-8000-${societe === "AT" ? "01" : "02"}${type}${String(rang).padStart(8, "0")}`;
const montant = (n) => `${new Intl.NumberFormat("fr-CD").format(n).replace(/[\u00a0\u202f]/g, " ")} CDF`;

function verifie({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function documentDemo({ societe, numero, nomClient, designation, quantite, prixHT, ht, tva, total, paye }) {
  const contenuQr = [
    "DEMONSTRATION - HORS DEF", societe.nom, numero, date, `${total} CDF`,
  ].join("\n");
  const qr = await QRCode.toBuffer(contenuQr, { margin: 4, width: 440, errorCorrectionLevel: "M" });

  const doc = new PDFDocument({
    size: "A4", margin: 42, info: { Title: `${numero} — Démonstration hors DEF` },
  });
  const result = new Promise((resolve, reject) => {
    const blocs = [];
    doc.on("data", (part) => blocs.push(part));
    doc.on("end", () => resolve(Buffer.concat(blocs)));
    doc.on("error", reject);
  });
  const ecrit = (texte, x, y, options = {}) => {
    const { taille = 10, gras = false, couleur = "#172844", width, align } = options;
    doc.font(gras ? "Helvetica-Bold" : "Helvetica").fontSize(taille).fillColor(couleur)
      .text(texte, x, y, { width, align, lineBreak: false });
  };
  const boite = (x, y, w, h, fond) => doc.roundedRect(x, y, w, h, 9).fill(fond);
  const ligne = (y) => doc.moveTo(42, y).lineTo(553, y).lineWidth(0.7).stroke("#d9e3ed");

  boite(42, 42, 511, 39, "#fff1d6");
  ecrit("DÉMONSTRATION · HORS DEF · SANS VALEUR FISCALE", 54, 57, {
    gras: true, couleur: "#714412", width: 487, align: "center",
  });
  const logo = societe.id === "imara" ? "../public/imara-invest.png" : "../components/apercu-marque-blanc.png";
  doc.image(fileURLToPath(new URL(logo, import.meta.url)), 42, 103, { fit: [54, 54] });
  ecrit(societe.nom, 108, 106, { taille: 13, gras: true, couleur: societe.couleur });
  ecrit("Modèle de facture", 108, 129, { taille: 29, gras: true });
  ecrit(numero, 399, 112, { taille: 13, gras: true, width: 154, align: "right" });
  ecrit("Émise le 02/12/2026", 399, 136, { width: 154, align: "right" });
  ecrit("Échéance le 23/12/2026", 399, 152, { width: 154, align: "right" });

  boite(42, 184, 246, 94, "#eff4f9");
  boite(307, 184, 246, 94, "#eff4f9");
  ecrit("ÉMETTEUR", 54, 198, { gras: true, couleur: societe.couleur });
  ecrit(societe.nom, 54, 219, { gras: true });
  ecrit("Kinshasa, RDC", 54, 237);
  ecrit("NIF émetteur : exemple non renseigné", 54, 254);
  ecrit("CLIENT FICTIF", 319, 198, { gras: true, couleur: societe.couleur });
  ecrit(nomClient, 319, 219, { gras: true });
  ecrit("Kinshasa, RDC", 319, 237);
  ecrit("NIF client : exemple non renseigné", 319, 254);

  boite(42, 301, 511, 29, societe.couleur);
  ecrit("Désignation", 53, 311, { gras: true, couleur: "#ffffff" });
  ecrit("Qté", 299, 311, { gras: true, couleur: "#ffffff", width: 34, align: "right" });
  ecrit("Prix unitaire HT", 345, 311, { gras: true, couleur: "#ffffff", width: 99, align: "right" });
  ecrit("Montant HT", 453, 311, { gras: true, couleur: "#ffffff", width: 89, align: "right" });
  ecrit(designation, 53, 350);
  ecrit(String(quantite), 299, 350, { width: 34, align: "right" });
  ecrit(montant(prixHT), 345, 350, { width: 99, align: "right" });
  ecrit(montant(ht), 453, 350, { width: 89, align: "right" });
  ligne(373);

  const totalLigne = (titre, valeur, y, gras = false) => {
    ecrit(titre, 324, y, { gras });
    ecrit(montant(valeur), 441, y, { gras, width: 101, align: "right" });
  };
  totalLigne("Total HT", ht, 393);
  totalLigne("TVA simulée (16 %)", tva, 414);
  boite(313, 434, 240, 32, "#e5f0f7");
  totalLigne("Total TTC", total, 445, true);
  totalLigne("Réglé", paye, 482);
  totalLigne("Reste à payer", total - paye, 503, true);

  ecrit("Moyen de paiement", 42, 393, { gras: true });
  ecrit(moyenPaiement, 42, 412);
  ecrit("QR de démonstration uniquement", 42, 547, { taille: 12, gras: true });
  ecrit("Il contient la référence et le montant de cet exemple.", 42, 568);
  ecrit("Aucun code d’authentification DEF n’a été émis.", 42, 585);
  doc.image(qr, 412, 535, { width: 130 });
  ligne(688);
  ecrit("Données fictives · Document réservé aux essais", 42, 708,
    { couleur: "#52647b", width: 511, align: "center" });
  doc.end();
  return result;
}

for (const societe of entreprises) {
  for (const [index, dossier] of societe.dossiers.entries()) {
    const [nom, designation, quantite, prixHT, proportion] = dossier;
    const rang = index + 1;
    const nomClient = `${nom} (TEST)`;
    const numero = `DEMO/${societe.code}/00${rang}`;
    const clientId = baseId(societe.code, "01", rang);
    const factureId = baseId(societe.code, "02", rang);
    const ht = quantite * prixHT;
    const tva = Math.round(ht * 0.16);
    const total = ht + tva;
    const paye = Math.round(total * proportion);
    const pdf = await documentDemo({ societe, numero, nomClient, designation, quantite, prixHT, ht, tva, total, paye });

    verifie(await supabase.from("clients").upsert({
      id: clientId, entreprise: societe.id, denomination: nomClient,
      adresse: "Kinshasa, RDC", email: `${societe.code.toLowerCase()}-demo-${rang}@example.com`,
    }, { onConflict: "id", ignoreDuplicates: true }));
    verifie(await supabase.from("factures").upsert({
      id: factureId, entreprise: societe.id, numero, client_id: clientId,
      objet: `Démonstration · ${designation}`, date, echeance, taux: 1, devise: "CDF",
      lignes: [{ designation, qte: quantite, pu: total / quantite }], statut: "emise",
    }, { onConflict: "id", ignoreDuplicates: true }));
    if (paye > 0) {
      verifie(await supabase.from("paiements").upsert({
        id: baseId(societe.code, "03", rang), entreprise: societe.id, facture_id: factureId,
        date, montant: paye, devise: "CDF", taux: 1, compte: "Banque CDF",
      }, { onConflict: "id", ignoreDuplicates: true }));
    }
    const chemin = `${societe.id}/factures-def/${factureId}/demonstration.pdf`;
    verifie(await supabase.storage.from("documents").upload(chemin, pdf, {
      upsert: true, contentType: "application/pdf",
    }));
  }
  console.log(`${societe.nom} — 5 clients, 5 factures et 5 PDF de démonstration disponibles`);
}
