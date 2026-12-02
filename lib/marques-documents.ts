import type { Entreprise } from "./entreprises";
import { BUCKET, televerser } from "./storage";
import { supabaseBrowser } from "./supabase-client";

export const typesMarque = [
  { id: "signature", nom: "Signature du CEO" },
  { id: "cachet", nom: "Cachet de l’entreprise" },
] as const;

export type TypeMarque = typeof typesMarque[number]["id"];
export type Marques = Partial<Record<TypeMarque, string>>;
export const reserveAuxDocumentsReels = (numero: string) => !numero.trim().toUpperCase().startsWith("DEMO/");

export const cheminMarque = (entreprise: Entreprise, type: TypeMarque) =>
  `${entreprise}/signatures/${type}`;

export async function deposerMarque(entreprise: Entreprise, type: TypeMarque, fichier: File) {
  if (!fichier.size || fichier.size > 3 * 1024 * 1024) throw new Error("Choisissez une image de 3 Mo maximum.");
  const octets = new Uint8Array(await fichier.slice(0, 8).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => octets[i] === v);
  const jpeg = octets[0] === 255 && octets[1] === 216 && octets[2] === 255;
  if (!png && !jpeg) throw new Error("Choisissez une image PNG ou JPEG.");
  const image = await createImageBitmap(fichier).catch(() => { throw new Error("Le fichier image est illisible."); });
  try {
    if (image.width > 2400 || image.height > 2400) throw new Error("Limitez chaque côté de l’image à 2 400 pixels.");
  } finally { image.close(); }
  await televerser(cheminMarque(entreprise, type),
    new File([fichier], fichier.name, { type: png ? "image/png" : "image/jpeg" }), entreprise, "0");
}

function lireImage(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result));
    lecteur.onerror = () => reject(new Error("Une image de signature ou de cachet est illisible."));
    lecteur.readAsDataURL(blob);
  });
}

export async function chargerMarques(entreprise: Entreprise): Promise<Marques> {
  const fichiers = supabaseBrowser(entreprise).storage.from(BUCKET);
  const { data, error } = await fichiers.list(`${entreprise}/signatures`);
  if (error) throw new Error("Impossible de vérifier la signature et le cachet.");
  const disponibles = typesMarque.filter(({ id }) => data.some((f) => f.name === id));
  const images = await Promise.all(disponibles.map(async ({ id }) => {
    const { data: image, error: e } = await fichiers.download(cheminMarque(entreprise, id));
    if (e) throw new Error("Impossible de récupérer la signature ou le cachet.");
    return [id, await lireImage(image)] as const;
  }));
  return Object.fromEntries(images);
}
