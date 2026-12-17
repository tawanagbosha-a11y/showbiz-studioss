import { z } from "zod";
import { LAUNCH_COUNTRIES } from "@/config/locale";
import { socialHandles } from "./socials";

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => v === "" || /^(\+|00)?\d{7,15}$/.test(v), "Enter a valid phone number, e.g. 077 123 4567 or +263 77 123 4567.");

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
  phone,
  company: z.string().trim().max(160).optional().default(""),
  industry: z.enum(["SPORTS", "FASHION", "CORPORATE", "OTHER"], { message: "Please choose an industry." }),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .refine((c) => (LAUNCH_COUNTRIES as readonly string[]).includes(c) || c === "OTHER", "Please choose a country."),
  city: z.string().trim().max(80).optional().default(""),
  socialHandles,
  services: z.array(z.string().max(60)).max(10).default([]),
  timeline: z.string().trim().max(60).optional().default(""),
  message: z.string().trim().max(4000).optional().default(""),
  source: z.string().trim().max(120).optional().default(""),
  consent: z.literal("on", { message: "Please agree so we can store your details and reply." }),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
});

export type EnquiryInput = z.infer<typeof enquirySchema>;

export type EnquiryState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors: Partial<Record<keyof EnquiryInput, string>>; values: Record<string, string | string[]> }
  | { status: "success"; firstName: string };
