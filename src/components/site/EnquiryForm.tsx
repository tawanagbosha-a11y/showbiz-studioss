"use client";

import { useActionState, useEffect, useRef } from "react";
import { submitEnquiry } from "@/app/actions/enquiry";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { useWhatsApp } from "@/components/BusinessProvider";
import type { EnquiryState } from "@/lib/validation/enquiry";

const industries = [
  { value: "", label: "Choose one" },
  { value: "SPORTS", label: "Sports club or league" },
  { value: "FASHION", label: "Fashion label" },
  { value: "CORPORATE", label: "Established / corporate brand" },
  { value: "OTHER", label: "Something else" },
];
const countries = [
  { value: "", label: "Choose one" },
  { value: "ZW", label: "Zimbabwe" },
  { value: "ZA", label: "South Africa" },
  { value: "BW", label: "Botswana" },
  { value: "ZM", label: "Zambia" },
  { value: "NA", label: "Namibia" },
  { value: "MZ", label: "Mozambique" },
  { value: "OTHER", label: "Another country" },
];
const timelines = [
  { value: "", label: "Not sure yet" },
  { value: "asap", label: "As soon as possible" },
  { value: "2-4-weeks", label: "In 2 to 4 weeks" },
  { value: "1-3-months", label: "In 1 to 3 months" },
  { value: "later", label: "Later this year" },
];

export function EnquiryForm({
  services,
  variant = "contact",
  defaultIndustry = "",
  defaultServices = [],
}: {
  services?: { slug: string; name: string }[];
  variant?: "contact" | "quote";
  defaultIndustry?: string;
  defaultServices?: string[];
}) {
  const whatsappLink = useWhatsApp();
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiry, { status: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);

  // Bring the thank-you (or the error summary) into view and give it focus for screen readers
  useEffect(() => {
    if (state.status === "idle" || !resultRef.current) return;
    resultRef.current.focus({ preventScroll: true });
    resultRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);

  if (state.status === "success") {
    return (
      <div ref={resultRef} tabIndex={-1} role="status" className="scroll-mt-24 rounded-sm border-2 border-electric bg-royal/50 p-8">
        <p className="eyebrow mb-3">Received</p>
        <h2 className="heading text-h2 text-ice">Thank you{state.firstName ? `, ${state.firstName}` : ""}.</h2>
        <p className="mt-4 max-w-[52ch] text-muted">
          Your enquiry is with us. We reply within one working day. If it&apos;s urgent, message us on WhatsApp and mention your name.
        </p>
        <Button href={whatsappLink(`Hi Showbiz Studios, I just sent an enquiry on your website${state.firstName ? ` (${state.firstName})` : ""}.`)} variant="whatsapp" className="mt-6">
          <WhatsAppIcon /> Continue on WhatsApp
        </Button>
      </div>
    );
  }

  const err = state.status === "error" ? state.fieldErrors : {};
  const v = state.status === "error" ? state.values : {};
  const val = (k: string, d = "") => (typeof v[k] === "string" ? (v[k] as string) : d);
  const chosen = Array.isArray(v.services) ? (v.services as string[]) : defaultServices;

  return (
    <form action={action} noValidate className="grid gap-5 sm:grid-cols-2">
      {state.status === "error" && (
        <div ref={resultRef} tabIndex={-1} role="alert" className="rounded-xs border-2 border-danger px-4 py-3 text-sm font-semibold text-danger sm:col-span-2">
          {state.message}
        </div>
      )}

      <Input label="Your name" name="name" required autoComplete="name" defaultValue={val("name")} error={err.name} />
      <Input label="Company / club / label" name="company" autoComplete="organization" defaultValue={val("company")} error={err.company} />
      <Input label="Email" name="email" type="email" required autoComplete="email" defaultValue={val("email")} error={err.email} />
      <Input label="Phone / WhatsApp" name="phone" type="tel" inputMode="tel" autoComplete="tel" hint="e.g. 077 123 4567 or +263 77 123 4567" defaultValue={val("phone")} error={err.phone} />
      <Select label="Industry" name="industry" required options={industries} defaultValue={val("industry", defaultIndustry)} error={err.industry} />
      <Select label="Country" name="country" required options={countries} defaultValue={val("country")} error={err.country} />
      <Input label="City / town" name="city" autoComplete="address-level2" defaultValue={val("city")} />
      <Input label="Social media handles" name="socialHandles" hint="e.g. @yourclub, tiktok.com/@yourclub" defaultValue={val("socialHandles")} />

      {variant === "quote" && services && (
        <fieldset className="flex flex-col gap-3 sm:col-span-2">
          <legend className="mb-2 text-sm font-semibold text-ice">What do you need? <span className="font-normal text-muted">(choose any)</span></legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <Checkbox key={s.slug} name="services" value={s.slug} label={s.name} defaultChecked={chosen.includes(s.slug)}
                className="rounded-xs border-2 border-line bg-navy p-4 has-checked:border-electric" />
            ))}
          </div>
        </fieldset>
      )}
      {variant === "quote" && <Select label="When do you need it?" name="timeline" options={timelines} defaultValue={val("timeline")} className="sm:col-span-2" />}

      <Textarea
        label={variant === "quote" ? "Tell us about the project" : "Your message"}
        name="message"
        hint={variant === "quote" ? "e.g. new crest and home kit for our U19 rugby team, launching in March" : undefined}
        defaultValue={val("message")}
        error={err.message}
        className="sm:col-span-2"
      />
      <Input label="How did you hear about us?" name="source" defaultValue={val("source")} className="sm:col-span-2" />

      {/* Honeypot: hidden from people and screen readers */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <div className="sm:col-span-2">
        <Checkbox
          name="consent"
          required
          label={<>I agree that Showbiz Studios may store these details to reply to my enquiry, as described in the <a href="/privacy" className="text-sky underline">privacy policy</a>.</>}
        />
        {err.consent && <p role="alert" className="mt-2 text-xs font-semibold text-danger">{err.consent}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Sending…" : variant === "quote" ? "Request my quote" : "Send message"}
        </Button>
        <p className="text-sm text-muted">We reply within one working day.</p>
      </div>
    </form>
  );
}
