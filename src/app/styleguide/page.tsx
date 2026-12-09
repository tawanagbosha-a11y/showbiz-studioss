import type { Metadata } from "next";
import Image from "next/image";
import {
  Badge, Button, Card, Checkbox, GrainImage, Input, Marquee, Section, SectionHeader, Select, Stamp, Textarea, WhatsAppIcon,
} from "@/components/ui";
import { whatsappLink } from "@/config/site";
import { ModalDemo } from "./ModalDemo";

export const metadata: Metadata = {
  title: "Style guide",
  robots: { index: false, follow: false }, // internal page
};

const swatches = [
  { group: "Backgrounds", items: [
    { name: "abyss", hex: "#030A1C", use: "Footer, modal backdrop" },
    { name: "midnight", hex: "#06122E", use: "Page background" },
    { name: "navy", hex: "#0A1F4D", use: "Alternate sections" },
    { name: "royal", hex: "#13317A", use: "Cards, panels" },
    { name: "cobalt", hex: "#1F4FC4", use: "Hover borders" },
  ]},
  { group: "Heading ladder", items: [
    { name: "ice", hex: "#D6E6FF", use: "H1 · 14.7:1" },
    { name: "sky", hex: "#8DBBFF", use: "H2 · 9.4:1" },
    { name: "electric", hex: "#3D7BFF", use: "H3, accent · 4.8:1" },
  ]},
  { group: "Text & status", items: [
    { name: "mist", hex: "#F2F7FF", use: "Body · 17.2:1" },
    { name: "muted", hex: "#9FB3D9", use: "Captions · 8.8:1" },
    { name: "success", hex: "#5FD4C4", use: "Paid, approved" },
    { name: "danger", hex: "#FF8A9A", use: "Errors" },
    { name: "warning", hex: "#FFD27A", use: "Placeholders only" },
  ]},
];

const logos = [
  { file: "logo-ice-knockout", note: "Default. Letters show the blue behind." },
  { file: "logo-electric-knockout", note: "Loud: sports, social posts." },
  { file: "logo-ice-navy", note: "Solid letters: any background, print." },
  { file: "logo-electric-midnight", note: "Solid, high energy." },
];

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line py-14 first:border-t-0 first:pt-0">
      <h2 id={id} className="heading mb-8 text-h2">{title}</h2>
      {children}
    </div>
  );
}

export default function StyleguidePage() {
  return (
    <>
      <Section grain className="relative overflow-hidden">
        <div aria-hidden className="halftone absolute -right-10 top-0 h-80 w-80" />
        <Stamp className="absolute right-4 top-4 hidden md:block" text="DESIGN SYSTEM · BLUE ON BLUE · V0.2 · " center="SBZ" />
        <SectionHeader
          level={1}
          eyebrow="Internal · Stage 2"
          title="Showbiz design system"
          intro="Modern Heritage, blue on blue. Every colour, font and component used on the site lives here. Tokens: src/styles/tokens.css. Components: src/components/ui."
        />
        <nav aria-label="Style guide sections" className="flex flex-wrap gap-2">
          {["colour", "type", "logo", "buttons", "badges", "cards", "forms", "image", "themes", "tokens"].map((s) => (
            <a key={s} href={`#${s}`} className="rounded-stamp border border-line px-3 py-1 text-xs font-bold uppercase tracking-widest text-muted hover:border-electric hover:text-ice">
              {s}
            </a>
          ))}
        </nav>
      </Section>

      <Section tone="navy">
        <Block id="colour" title="Colour">
          <div className="flex flex-col gap-10">
            {swatches.map((g) => (
              <div key={g.group}>
                <h3 className="heading mb-4 text-h3">{g.group}</h3>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {g.items.map((s) => (
                    <li key={s.name} className="overflow-hidden rounded-xs border border-line">
                      <div className="h-20" style={{ background: s.hex }} />
                      <div className="bg-midnight p-3 text-xs">
                        <p className="font-bold text-ice">{s.name}</p>
                        <p className="font-mono text-muted">{s.hex}</p>
                        <p className="mt-1 text-muted">{s.use}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Block>

        <Block id="type" title="Typography">
          <p className="mb-8 max-w-[60ch] text-muted">
            <strong className="text-ice">Fraunces</strong> (serif, headlines) with <strong className="text-ice">Montserrat</strong> (sans, body; same feel as the logo).
            Both free under the SIL Open Font Licence, self-hosted by Next.js (no Google request from the visitor&apos;s phone).
          </p>
          <div className="flex flex-col gap-6">
            <p className="heading text-display text-ice">Display</p>
            <h1 className="heading text-h1">H1 in ice: the page title</h1>
            <h2 className="heading text-h2">H2 in sky: a section heading</h2>
            <h3 className="heading text-h3">H3 in electric: a sub-heading</h3>
            <p className="eyebrow">Eyebrow label · electric</p>
            <p className="max-w-[60ch] text-lead text-mist">Lead paragraph in mist. Used once, under a heading, to set the scene.</p>
            <p className="max-w-[60ch] text-mist">
              Body copy in mist at 16px. Long-form text stays under 70 characters a line so it reads easily on a phone.
            </p>
            <p className="text-sm text-muted">Caption in muted, for meta and small print.</p>
          </div>
        </Block>

        <Block id="logo" title="Logo">
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {logos.map((l, i) => (
              <li key={l.file} className={`flex flex-col gap-3 rounded-xs border border-line p-5 ${i % 2 ? "bg-navy" : "bg-midnight"}`}>
                <Image src={`/brand/${l.file}.webp`} alt={`Showbiz logo, ${l.file}`} width={160} height={139} className="h-auto w-full max-w-40" />
                <p className="text-xs font-bold text-ice">{l.file}</p>
                <p className="text-xs text-muted">{l.note}</p>
              </li>
            ))}
          </ul>
        </Block>
      </Section>

      <Section tone="midnight">
        <Block id="buttons" title="Buttons">
          <div className="flex flex-wrap items-center gap-4">
            <Button>Get a quote</Button>
            <Button variant="secondary">See our work</Button>
            <Button variant="ghost">Read the process</Button>
            <Button variant="whatsapp" href={whatsappLink()}><WhatsAppIcon /> WhatsApp</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
          </div>
          <p className="mt-4 text-sm text-muted">Tab through to see focus rings. All buttons are at least 44px tall on phones.</p>
        </Block>

        <Block id="badges" title="Badges & stamps">
          <div className="flex flex-wrap items-center gap-3">
            <Badge>Sports</Badge>
            <Badge tone="sky">In progress</Badge>
            <Badge tone="ice">New</Badge>
            <Badge tone="placeholder">Placeholder</Badge>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-8">
            <Stamp />
            <Stamp text="MATCH DAY · KITS · CRESTS · GRAPHICS · " center="CLUB" rotate={8} className="text-sky" />
            <Stamp text="LOOKBOOK · EDITORIAL · CAMPAIGN · " center="SS27" rotate={0} className="text-ice" size={112} />
          </div>
          <p className="mt-4 text-sm text-muted">The founding year on the stamp is a placeholder until you confirm it.</p>
        </Block>

        <Block id="cards" title="Cards">
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card as="li" eyebrow="Service" title="Logo & identity" interactive footer={<Button variant="ghost" href="/services">Details →</Button>}>
              Marks, colours and type that hold up on a jersey, a billboard and a phone screen.
            </Card>
            <Card as="li" eyebrow="Process · Step 2" title="Concept">
              Two or three directions, presented with the thinking behind each.
            </Card>
            <Card as="li" eyebrow="Project" title="Client name here" footer={<Badge tone="placeholder">Placeholder</Badge>}>
              Portfolio cards show only real, approved work. This one is a marked placeholder.
            </Card>
          </ul>
        </Block>

        <Block id="forms" title="Forms">
          <form className="grid max-w-2xl gap-5 sm:grid-cols-2" action="#">
            <Input label="Full name" name="name" required autoComplete="name" placeholder="e.g. Tendai Moyo" />
            <Input label="WhatsApp number" name="phone" type="tel" inputMode="tel" autoComplete="tel" hint="With country code, e.g. +263…" />
            <Input label="Email" name="email" type="email" autoComplete="email" error="Please enter a valid email address." defaultValue="not-an-email" className="sm:col-span-2" />
            <Select label="Industry" name="industry" options={[
              { value: "sports", label: "Sports club" },
              { value: "fashion", label: "Fashion brand" },
              { value: "corporate", label: "Corporate brand" },
              { value: "other", label: "Something else" },
            ]} />
            <Select label="Country" name="country" options={[
              { value: "ZW", label: "Zimbabwe" }, { value: "ZA", label: "South Africa" }, { value: "BW", label: "Botswana" },
              { value: "ZM", label: "Zambia" }, { value: "NA", label: "Namibia" }, { value: "MZ", label: "Mozambique" },
            ]} />
            <Textarea label="Tell us about the project" name="message" className="sm:col-span-2" />
            <Checkbox className="sm:col-span-2" name="consent" label="I agree to Showbiz Studios storing my details to reply to this enquiry." />
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <Button type="submit">Send enquiry</Button>
              <ModalDemo />
            </div>
          </form>
        </Block>
      </Section>

      <Marquee items={["Branding", "Sports kits", "Match-day graphics", "Lookbooks", "Social content", "Brand refresh", "Print"]} />

      <Section tone="navy">
        <Block id="image" title="Image with grain">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <GrainImage alt="" ratio="4/5" />
            <GrainImage alt="" ratio="4/5" placeholderLabel="Kit mockup" />
            <GrainImage alt="" ratio="4/5" placeholderLabel="Lookbook shot" className="hidden sm:block" />
          </div>
          <p className="mt-4 text-sm text-muted">
            Real photos get a film-grain overlay and a light blue wash so every image feels part of the brand. No image yet? It shows a marked placeholder, never stock pretending to be client work.
          </p>
        </Block>
      </Section>

      {/* ---------- Section themes ---------- */}
      <div id="themes">
        <Section theme="sports" grain aria-labelledby="t-sports">
          <div className="grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <SectionHeader id="t-sports" eyebrow="Theme · Sports" title="Built for match day." intro="Rugby, hockey, pool and more: crests, kits, sponsor decks and graphics for every fixture." />
              <div className="flex flex-wrap gap-3">
                <Badge>Rugby</Badge><Badge>Hockey</Badge><Badge>Pool</Badge><Badge tone="sky">+ more</Badge>
              </div>
            </div>
            <Stamp text="CREST · KIT · MATCH DAY · SPONSORS · " center="CLUB" size={200} rotate={-8} className="justify-self-center" />
          </div>
        </Section>

        <Section theme="fashion" grain aria-labelledby="t-fashion">
          <div className="grid items-end gap-10 md:grid-cols-[1fr_1fr]">
            <div>
              <p className="eyebrow mb-6">Theme · Fashion</p>
              <h2 id="t-fashion" className="heading text-display text-ice">The new<br />vintage.</h2>
              <p className="mt-6 max-w-[42ch] text-lead text-muted">Editorial lookbooks and identities with heritage craft and street energy.</p>
            </div>
            <GrainImage alt="" ratio="3/4" placeholderLabel="Editorial image" />
          </div>
        </Section>

        <Section theme="corporate" aria-labelledby="t-corporate">
          <SectionHeader id="t-corporate" eyebrow="Theme · Corporate" title="A calmer, clearer presence online." intro="For established brands whose social media doesn't yet match their name: audit, content calendar, templates, refresh." />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {["Social audit", "Content calendar", "Post templates", "Brand refresh"].map((t, i) => (
              <Card as="li" key={t} eyebrow={`0${i + 1}`} title={t} />
            ))}
          </ul>
        </Section>
      </div>

      <Section tone="midnight">
        <Block id="tokens" title="Spacing, radius, shadow">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="heading mb-4 text-h3">Spacing</h3>
              <ul className="flex flex-col gap-2 text-sm text-muted">
                {[1, 2, 4, 6, 8, 12, 16].map((n) => (
                  <li key={n} className="flex items-center gap-3">
                    <span className="inline-block h-3 bg-electric" style={{ width: n * 4 }} /> {n * 4}px
                  </li>
                ))}
                <li className="mt-2">Section padding: 64–128px (fluid). Page gutter: 16–40px.</li>
              </ul>
            </div>
            <div>
              <h3 className="heading mb-4 text-h3">Radius</h3>
              <div className="flex flex-wrap gap-4">
                {[["xs", "rounded-xs"], ["sm", "rounded-sm"], ["md", "rounded-md"], ["stamp", "rounded-stamp"]].map(([n, c]) => (
                  <div key={n} className={`grid h-16 w-16 place-items-center border-2 border-sky text-xs text-ice ${c}`}>{n}</div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="heading mb-4 text-h3">Shadow</h3>
              <div className="flex flex-wrap gap-6">
                <div className="grid h-16 w-24 place-items-center rounded-sm bg-royal text-xs shadow-lift">lift</div>
                <div className="grid h-16 w-24 place-items-center rounded-sm bg-royal text-xs shadow-glow">glow</div>
                <div className="grid h-16 w-24 place-items-center rounded-xs bg-royal text-xs shadow-press">press</div>
              </div>
            </div>
          </div>
        </Block>
      </Section>
    </>
  );
}
