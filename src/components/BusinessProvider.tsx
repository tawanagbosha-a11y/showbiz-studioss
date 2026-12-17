"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_BUSINESS, waLink, type Business } from "@/config/business";

const Ctx = createContext<Business>(DEFAULT_BUSINESS);

/** Gives browser components the business details saved in Admin > Settings. */
export function BusinessProvider({ value, children }: { value: Business; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useBusiness = () => useContext(Ctx);
export const useWhatsApp = () => {
  const b = useBusiness();
  return (message?: string) => waLink(b, message);
};
