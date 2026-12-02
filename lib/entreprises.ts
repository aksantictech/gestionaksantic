import { SOCIETE, SOCIETE_CONTACT } from "./money";

export const entreprises = {
  aksantic: { ...SOCIETE, ...SOCIETE_CONTACT, nom: "Aksantic Tech" },
  imara: {
    nom: "Imara Invest",
    denomination: "IMARA INVEST SARL",
    nomUsage: "IMARA INVEST",
    sigle: "IMARA",
    rccm: "CD/KNG/RCCM/26-B-05009",
    idNat: "01-H5300-N21013P",
    nif: process.env.NEXT_PUBLIC_IMARA_NIF ?? "",
    siege: "Concession COTEX n°63, avenue Colonel Mondjiba, Gombe",
    ville: "Kinshasa, RDC",
    site: "",
    email: "",
    tel: "",
  },
};

export type Entreprise = keyof typeof entreprises;
export function estEntreprise(value: unknown): value is Entreprise {
  return value === "aksantic" || value === "imara";
}
