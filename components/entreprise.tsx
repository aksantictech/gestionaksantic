"use client";

import { createContext, useContext } from "react";
import type { Entreprise } from "@/lib/entreprises";

export const EntrepriseContexte = createContext<Entreprise>("aksantic");
export const useEntreprise = () => useContext(EntrepriseContexte);

export function ImaraLogo({ size }: { size: number }) {
  return <img src="/imara-invest.png" width={size} height={size}
    alt="Imara Invest" className="shrink-0 rounded-lg object-contain" />;
}
