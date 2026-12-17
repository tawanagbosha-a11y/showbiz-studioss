import Link from "next/link";
import { Suspense } from "react";
import { Input, Textarea } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { DEFAULT_EMAIL_TEXT, isPlaceholder, type EmailTemplateKey } from "@/config/business";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { loadBusiness } from "@/lib/settings/business";
import { AdminForm } from "../AdminForm";
import { Loading, PageTitle, Panel } from "../ui";
import { saveBusiness, saveEmailText } from "./actions";

async function Settings() {
  await requireAdmin();
  const [b, row] = await Promise.all([loadBusiness(), db.setting.findUnique({ where: { key: "emailTemplates" } })]);
  const saved = (row?.value ?? {}) as Partial<Record<EmailTemplateKey, { subject: string; intro: string }>>;
  const ph = (v: string) => (isPlaceholder(v) ? "Placeholder: replace with the real value" : undefined);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title="Business details" intro="Used across the website, footer, emails, quotes and invoices. Anything written [LIKE_THIS] is shown as a placeholder.">
        <AdminForm action={saveBusiness}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Phone" name="phone" required defaultValue={b.phone} hint="International format, e.g. +263784948555" />
            <Input label="WhatsApp number" name="whatsapp" required defaultValue={b.whatsapp} hint="With country code; spaces are fine" />
            <Input label="WhatsApp starter message" name="whatsappMessage" required defaultValue={b.whatsappMessage} className="sm:col-span-2" />
            <Input label="Email" name="email" type="email" required defaultValue={b.email} className="sm:col-span-2" />
            <Input label="Street" name="street" defaultValue={b.street} hint={ph(b.street)} />
            <Input label="Suburb" name="suburb" defaultValue={b.suburb} />
            <Input label="City" name="city" required defaultValue={b.city} />
            <Input label="Country" name="country" required defaultValue={b.country} />
            <Input label="Country code" name="countryCode" required maxLength={2} defaultValue={b.countryCode} />
            <Input label="Social links" name="socials" defaultValue={b.socials} hint={ph(b.socials) ?? "Comma separated"} />
            <Input label="Business registration no." name="businessRegistration" defaultValue={b.businessRegistration} hint={ph(b.businessRegistration)} />
            <Input label="Tax / VAT number" name="taxNumber" defaultValue={b.taxNumber} hint={ph(b.taxNumber)} />
            <Textarea label="How to pay (shown on invoices)" name="paymentInstructions" rows={4} defaultValue={b.paymentInstructions} className="sm:col-span-2"
              hint="e.g. bank name, account number, EcoCash merchant code. Leave empty until online payments are set up." />
          </div>
        </AdminForm>
        <p className="mt-6 text-sm text-muted">Prices, deposit %, quote validity, currencies and tax are on the <Link href="/admin/rates" className="text-sky underline">Rates</Link> page.</p>
      </Panel>

      <Panel title="Email wording" intro="Change the subject line and opening sentence of each email. Leave a box empty to use the default (shown greyed). Words in {braces} are filled in automatically.">
        <AdminForm action={saveEmailText} submit="Save wording">
          {(Object.keys(DEFAULT_EMAIL_TEXT) as EmailTemplateKey[]).map((k) => {
            const d = DEFAULT_EMAIL_TEXT[k];
            return (
              <fieldset key={k} className="grid gap-3 border-t border-line pt-4 first:border-0 first:pt-0">
                <legend className="mb-1 text-sm font-bold text-sky">{d.label} <span className="font-normal text-muted">· can use {d.vars}</span></legend>
                <Input label="Subject" name={`${k}.subject`} defaultValue={saved[k]?.subject ?? ""} placeholder={d.subject} />
                <Textarea label="Opening" name={`${k}.intro`} rows={2} defaultValue={saved[k]?.intro ?? ""} placeholder={d.intro} />
              </fieldset>
            );
          })}
        </AdminForm>
      </Panel>

      <Panel title="Team members" intro="Planned for later: extra logins with roles (designer, account manager) and limits on what each can see. For now the admin area is for the owner only.">
        <p className="text-sm text-muted">Admin logins are created with <code className="text-sky">npm run admin:create</code> on the server.</p>
      </Panel>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Section tone="navy">
      <PageTitle title="Settings" intro="Contact details, WhatsApp, business info and email wording. Changes show on the website straight away." />
      <Suspense fallback={<Loading />}><Settings /></Suspense>
    </Section>
  );
}
