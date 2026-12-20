"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { requestQuote } from "@/app/actions/quote";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { Badge } from "@/components/ui/Stamp";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { useWhatsApp } from "@/components/BusinessProvider";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { calculateQuote, convertMinor, currencyForCountry, PricingError } from "@/lib/pricing/engine";
import type { PricingConfig, PricingRate } from "@/lib/pricing/types";

type ServiceOption = { slug: string; name: string; industry: string | null; rates: PricingRate[] };

const INDUSTRIES = [
  { value: "SPORTS", label: "Sports", hint: "Clubs, teams, leagues" },
  { value: "FASHION", label: "Fashion", hint: "Labels, designers, boutiques" },
  { value: "CORPORATE", label: "Corporate", hint: "Established brands" },
  { value: "OTHER", label: "Something else", hint: "Events, artists, startups…" },
] as const;

const COUNTRIES = [
  { value: "ZW", label: "Zimbabwe" }, { value: "ZA", label: "South Africa" }, { value: "BW", label: "Botswana" },
  { value: "ZM", label: "Zambia" }, { value: "NA", label: "Namibia" }, { value: "MZ", label: "Mozambique" },
  { value: "OTHER", label: "Another country" },
];

const STEPS = ["Who it's for", "What you need", "Timeline", "Your details"];

export function QuoteWizard({
  config, services, defaultIndustry = "", defaultService = "", defaultCountry = "ZW",
}: {
  config: PricingConfig;
  services: ServiceOption[];
  defaultIndustry?: string;
  defaultService?: string;
  defaultCountry?: string;
}) {
  const whatsappLink = useWhatsApp();
  const router = useRouter();
  const [step, setStep] = useState(defaultIndustry ? 1 : 0);
  const [industry, setIndustry] = useState(defaultIndustry);
  const [qty, setQty] = useState<Record<string, number>>(() => {
    const s = services.find((x) => x.slug === defaultService);
    return s?.rates[0] ? { [s.rates[0].code]: 1 } : {};
  });
  const [unpriced, setUnpriced] = useState<string[]>(() => {
    const s = services.find((x) => x.slug === defaultService);
    return s && s.rates.length === 0 ? [s.slug] : [];
  });
  const [rush, setRush] = useState(false);
  const [country, setCountry] = useState(defaultCountry);
  const [currency, setCurrency] = useState(() => currencyForCountry(config, defaultCountry === "OTHER" ? "ZZ" : defaultCountry));
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"enquiry" | null>(null);
  const [pending, startTransition] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  const rushRate = config.rates.find((r) => r.kind === "RUSH_FEE");
  const currencies = Object.keys(config.currencies);

  const onCountry = (c: string) => {
    setCountry(c);
    if (!currencyTouched) setCurrency(currencyForCountry(config, c === "OTHER" ? "ZZ" : c));
  };

  const items = Object.entries(qty).filter(([, n]) => n > 0).map(([code, quantity]) => ({ code, quantity }));

  // Live preview: the SAME engine the server uses (the server still recalculates on submit)
  const preview = useMemo(() => {
    if (items.length === 0) return null;
    try {
      return calculateQuote(config, { items, rush, country: country === "OTHER" ? "ZZ" : country, currency });
    } catch (e) {
      return e instanceof PricingError ? e : null;
    }
  }, [config, items, rush, country, currency]);

  // Industry-specific services first
  const sorted = useMemo(
    () => [...services].sort((a, b) => Number(b.industry === industry) - Number(a.industry === industry)),
    [services, industry],
  );

  const go = (n: number) => {
    setError(null);
    setStep(n);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const next = () => {
    if (step === 0 && !industry) return setError("Choose who the project is for.");
    if (step === 1 && items.length === 0 && unpriced.length === 0) return setError("Choose at least one service.");
    go(step + 1);
  };

  const submit = (form: FormData) => {
    setError(null);
    const payload = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      company: String(form.get("company") ?? ""),
      message: String(form.get("message") ?? ""),
      source: String(form.get("source") ?? ""),
      city: String(form.get("city") ?? ""),
      socialHandles: String(form.get("socialHandles") ?? ""),
      consent: form.get("consent") === "on",
      industry, country, currency, items, unpricedServices: unpriced, rush,
    };
    startTransition(async () => {
      const res = await requestQuote(payload, String(form.get("website") ?? ""));
      if (res.kind === "quote") router.push(`/quote/${res.token}`);
      else if (res.kind === "enquiry") setDone("enquiry");
      else {
        setError(res.message);
        if (res.field === "items") go(1);
        else if (res.field === "industry") go(0);
      }
    });
  };

  const money = (minor: number) => formatMoney(minor, currency);
  const unit = (r: PricingRate) => (r.percentBps != null ? `${r.percentBps / 100}%` : money(convertMinor(r.priceUsdMinor, config.currencies[currency]?.rate ?? 1)));

  if (done === "enquiry") {
    return (
      <div role="status" tabIndex={-1} className="rounded-sm border-2 border-electric bg-royal/50 p-8">
        <p className="eyebrow mb-3">Received</p>
        <h2 className="heading text-h2 text-ice">Thank you. We&apos;ll price this for you.</h2>
        <p className="mt-4 max-w-[52ch] text-muted">
          The services you chose are priced to each project, so we&apos;ll send you a written quote within one working day.
        </p>
        <Button href={whatsappLink("Hi Showbiz Studios, I just requested a quote on your website.")} variant="whatsapp" className="mt-6">
          <WhatsAppIcon /> Continue on WhatsApp
        </Button>
      </div>
    );
  }

  const total = preview && !(preview instanceof PricingError) ? preview : null;

  const summary = (
    <aside aria-label="Your quote so far" className="rounded-sm border border-line bg-midnight p-6 lg:sticky lg:top-28">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="eyebrow">Your estimate</h2>
        {currencies.length > 1 && <label className="flex items-center gap-2 text-xs text-muted">
          <span>Currency</span>
          <select
            value={currency}
            onChange={(e) => { setCurrency(e.target.value); setCurrencyTouched(true); }}
            className="rounded-xs border border-line bg-navy px-2 py-1 text-sm text-ice"
          >
            {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>}
      </div>

      {!total && unpriced.length === 0 && <p className="text-sm text-muted">Choose services to see a live price.</p>}
      {preview instanceof PricingError && <p className="text-sm text-danger">{preview.message}</p>}

      {total && (
        <dl className="flex flex-col gap-2 text-sm" aria-live="polite">
          {total.lines.map((l) => (
            <div key={l.code} className="flex justify-between gap-4">
              <dt className="text-mist">{l.description}{l.quantity > 1 && <span className="text-muted"> × {l.quantity}</span>}</dt>
              <dd className="tabular-nums text-ice">{money(l.totalMinor)}</dd>
            </div>
          ))}
          {total.taxMinor > 0 && (
            <div className="flex justify-between gap-4 text-muted"><dt>{total.taxName} ({total.taxBps / 100}%)</dt><dd className="tabular-nums">{money(total.taxMinor)}</dd></div>
          )}
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line pt-3">
            <dt className="font-bold text-ice">Total</dt>
            <dd className="font-display text-h3 tabular-nums text-sky">{money(total.totalMinor)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-muted">
            <dt>Deposit to start ({total.depositPercent}%)</dt><dd className="tabular-nums">{money(total.depositMinor)}</dd>
          </div>
          {total.revisionLimit != null && <p className="text-xs text-muted">Includes up to {total.revisionLimit} revision rounds.</p>}
        </dl>
      )}

      {unpriced.length > 0 && (
        <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
          <span className="text-ice">Priced on request:</span>{" "}
          {unpriced.map((s) => services.find((x) => x.slug === s)?.name).join(", ")}. We&apos;ll add these to your quote.
        </p>
      )}
      {total?.usesPlaceholders && (
        <p className="mt-4 text-xs text-warning">Exchange rate for {currency} is provisional. Final amounts are confirmed on your quote.</p>
      )}
      <p className="mt-4 text-xs text-muted">Estimate only. Your quote is confirmed by us on submit.</p>
    </aside>
  );

  return (
    <div ref={topRef} className="scroll-mt-24 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
      <div>
        {/* Progress */}
        <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Progress">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className="flex flex-col gap-2">
              <span className={cn("h-1 rounded-stamp", i <= step ? "bg-electric" : "bg-line")} />
              <span className={cn("hidden text-xs font-semibold sm:block", i === step ? "text-ice" : "text-muted")}>{i + 1}. {label}</span>
            </li>
          ))}
        </ol>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted sm:hidden">Step {step + 1} of 4 · {STEPS[step]}</p>

        {error && <p role="alert" className="mb-6 rounded-xs border-2 border-danger px-4 py-3 text-sm font-semibold text-danger">{error}</p>}

        {step === 0 && (
          <fieldset>
            <legend className="heading mb-6 text-h2">Who is the project for?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {INDUSTRIES.map((o) => (
                <label key={o.value} className={cn("flex cursor-pointer flex-col gap-1 rounded-sm border-2 p-5 transition-colors", industry === o.value ? "border-electric bg-royal" : "border-line bg-navy hover:border-cobalt")}>
                  <input type="radio" name="industry" value={o.value} checked={industry === o.value} onChange={() => setIndustry(o.value)} className="sr-only" />
                  <span className="heading text-h3 text-ice">{o.label}</span>
                  <span className="text-sm text-muted">{o.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset>
            <legend className="heading mb-2 text-h2">What do you need?</legend>
            <p className="mb-6 text-muted">Pick as many as you like. Prices update as you go.</p>
            <ul className="flex flex-col gap-3">
              {sorted.map((s) =>
                s.rates.length > 0 ? (
                  s.rates.map((r) => {
                    const n = qty[r.code] ?? 0;
                    const set = (v: number) => setQty((q) => ({ ...q, [r.code]: Math.max(0, Math.min(r.allowQuantity ? r.maxQuantity : 1, v)) }));
                    return (
                      <li key={r.code} className={cn("flex flex-col gap-3 rounded-sm border-2 p-4 sm:flex-row sm:items-center sm:gap-4", n > 0 ? "border-electric bg-royal/60" : "border-line bg-navy")}>
                        <label className="flex min-w-0 cursor-pointer items-start gap-3 sm:flex-1">
                          <input type="checkbox" checked={n > 0} onChange={(e) => set(e.target.checked ? 1 : 0)} className="mt-1 h-5 w-5 shrink-0 accent-electric" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-ice">{s.rates.length > 1 ? r.name : s.name}</span>
                            {r.description && <span className="block text-sm text-muted">{r.description}</span>}
                            {r.isPlaceholder && <Badge tone="placeholder" className="mt-2">Provisional price</Badge>}
                            {r.priceIsFrom && <span className="mt-1 block text-xs text-mist">Starting price: we confirm the final figure after seeing your footage and brief.</span>}
                          </span>
                        </label>
                        <div className="flex items-center justify-end gap-3 pl-8 sm:pl-0">
                          {r.allowQuantity && n > 0 && (
                            <div className="flex items-center rounded-xs border border-line" role="group" aria-label={`Quantity of ${r.name}`}>
                              <button type="button" onClick={() => set(n - 1)} aria-label="One less" className="grid h-10 w-10 place-items-center text-sky hover:text-ice">−</button>
                              <span className="w-8 text-center tabular-nums text-ice" aria-live="polite">{n}</span>
                              <button type="button" onClick={() => set(n + 1)} aria-label="One more" disabled={n >= r.maxQuantity} className="grid h-10 w-10 place-items-center text-sky hover:text-ice disabled:opacity-40">+</button>
                            </div>
                          )}
                          <span className="whitespace-nowrap text-right font-display text-lg text-sky">
                            {unit(r)}{r.allowQuantity && <span className="block font-sans text-xs text-muted">each</span>}
                          </span>
                        </div>
                      </li>
                    );
                  })
                ) : (
                  <li key={s.slug} className={cn("rounded-sm border-2 p-4", unpriced.includes(s.slug) ? "border-sky bg-royal/40" : "border-dashed border-line bg-navy")}>
                    <label className="flex cursor-pointer items-start gap-3">
                      <input type="checkbox" checked={unpriced.includes(s.slug)}
                        onChange={(e) => setUnpriced((u) => (e.target.checked ? [...u, s.slug] : u.filter((x) => x !== s.slug)))}
                        className="mt-1 h-5 w-5 shrink-0 accent-electric" />
                      <span className="flex-1">
                        <span className="block font-semibold text-ice">{s.name}</span>
                        <span className="block text-sm text-muted">Priced on request. We&apos;ll quote this one by hand.</span>
                      </span>
                    </label>
                  </li>
                ),
              )}
            </ul>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="heading mb-6 text-h2">When do you need it?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { v: false, t: "Standard", d: "Our normal turnaround, agreed on your quote." },
                ...(rushRate ? [{ v: true, t: "Rush", d: rushRate.percentBps != null ? `Faster turnaround: +${rushRate.percentBps / 100}% of the project.` : `Faster turnaround: +${unit(rushRate)}.` }] : []),
              ].map((o) => (
                <label key={o.t} className={cn("flex cursor-pointer flex-col gap-1 rounded-sm border-2 p-5", rush === o.v ? "border-electric bg-royal" : "border-line bg-navy hover:border-cobalt")}>
                  <input type="radio" name="rush" checked={rush === o.v} onChange={() => setRush(o.v)} className="sr-only" />
                  <span className="heading text-h3 text-ice">{o.t}</span>
                  <span className="text-sm text-muted">{o.d}</span>
                </label>
              ))}
            </div>
            {!rushRate && <p className="mt-4 text-sm text-muted">Need it urgently? Mention your deadline in the next step and we&apos;ll tell you what&apos;s possible.</p>}
          </fieldset>
        )}

        <form action={submit} noValidate hidden={step !== 3} className="grid gap-5 sm:grid-cols-2">
          <h2 className="heading text-h2 sm:col-span-2">Where should we send it?</h2>
          <Input label="Your name" name="name" required autoComplete="name" />
          <Input label="Company / club / label" name="company" autoComplete="organization" />
          <Input label="Email" name="email" type="email" required autoComplete="email" />
          <Input label="Phone / WhatsApp" name="phone" type="tel" inputMode="tel" autoComplete="tel" hint="e.g. 077 123 4567 or +263 77 123 4567" />
          <Select label="Country" name="country" required options={COUNTRIES} value={country} onChange={(e) => onCountry(e.target.value)} />
          <Input label="City / town" name="city" autoComplete="address-level2" />
          <Input label="Social media handles" name="socialHandles" hint="e.g. @yourclub, tiktok.com/@yourclub" />
          {currencies.length > 1 && <Select label="Show prices in" name="currency" options={currencies.map((c) => ({ value: c, label: c }))} value={currency}
            onChange={(e) => { setCurrency(e.target.value); setCurrencyTouched(true); }} />}
          <Textarea label="Anything else we should know?" name="message" hint="Deadlines, colours, references, sponsors…" className="sm:col-span-2" />
          <Input label="How did you hear about us?" name="source" className="sm:col-span-2" />
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>
          <Checkbox name="consent" required className="sm:col-span-2"
            label={<>I agree that Showbiz Studios may store these details to prepare my quote, as described in the <a href="/privacy" className="text-sky underline">privacy policy</a>.</>} />
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <Button variant="secondary" onClick={() => go(2)}>Back</Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Preparing your quote…" : items.length ? "Get my quote" : "Send my request"}
            </Button>
          </div>
        </form>

        {step < 3 && (
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {step > 0 && <Button variant="secondary" onClick={() => go(step - 1)}>Back</Button>}
            <Button onClick={next} size="lg">Next</Button>
            {total && <span className="text-sm text-muted lg:hidden">Total so far: <span className="text-ice">{money(total.totalMinor)}</span></span>}
          </div>
        )}
      </div>

      {summary}
    </div>
  );
}
