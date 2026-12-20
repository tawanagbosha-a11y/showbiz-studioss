/**
 * Public website copy. Honest by design: no invented clients, numbers, awards or testimonials.
 * Edit wording here; prices never live here (they come from the rates table).
 */
import type { Industry } from "@prisma/client";

export type ServiceContent = {
  slug: string; // matches services.slug in the database
  name: string;
  industry: Industry | null;
  short: string;
  includes: string[];
};

export const services: ServiceContent[] = [
  {
    slug: "brand-identity",
    name: "Logo & Brand Identity",
    industry: null,
    short: "A mark, colours and type that hold up on a jersey, a shop front and a phone screen.",
    includes: ["Logo and variations", "Colour palette and fonts", "Brand guidelines (PDF)", "Social profile kit"],
  },
  {
    slug: "print",
    name: "Posters, Flyers & Print",
    industry: null,
    short: "Flyers, posters, banners and stationery, set up properly for the printer.",
    includes: ["Print-ready files with bleed", "Digital versions for WhatsApp and social", "Printer liaison on request"],
  },
  {
    slug: "animation",
    name: "Custom Animations",
    industry: null,
    short: "Logo reveals, match-day motion and animated posts that stop the scroll.",
    includes: ["Logo animation", "Animated social posts and stories", "Match-day and launch motion", "Sized for every platform"],
  },
  {
    slug: "video-editing",
    name: "Video Editing",
    industry: null,
    short: "Your footage cut, coloured and finished into something people watch to the end.",
    includes: ["Edit and story structure", "Colour grading", "Sound clean-up and music", "Versions for social and screen"],
  },
  {
    slug: "social-content",
    name: "Social Media Content",
    industry: null,
    short: "Posts, stories and templates that keep your feed consistent week after week.",
    includes: ["Content calendar", "Post and story designs", "Editable templates", "Caption guidance"],
  },
  {
    slug: "sports-kits",
    name: "Sports Team Kits & Graphics",
    industry: "SPORTS",
    short: "Crests, kits and match-day graphics for clubs that want to look the part.",
    includes: ["Club crest or refresh", "Home, away and training kit designs", "Match-day and results templates", "Sponsor deck"],
  },
  {
    slug: "fashion-lookbook",
    name: "Fashion Lookbooks",
    industry: "FASHION",
    short: "Editorial lookbooks and campaign layouts that sell the collection, not just show it.",
    includes: ["Art direction and shot list", "Lookbook layout (print and digital)", "Campaign social assets", "Line sheets"],
  },
  {
    slug: "corporate-refresh",
    name: "Corporate Brand Refresh",
    industry: "CORPORATE",
    short: "For established brands whose social presence hasn't kept up with their reputation.",
    includes: ["Social media audit", "Refreshed visual system", "Content calendar", "Template library for your team"],
  },
];

export const processSteps = [
  { title: "Enquire", body: "Tell us what you need on the form or WhatsApp. We reply within one working day." },
  { title: "Quote", body: "You get a written quote from our published rates. No surprises later." },
  { title: "Deposit & brief", body: "A deposit books your slot. You fill in a short brief so we start with the right facts." },
  { title: "Design & revisions", body: "We share concepts in your client portal. Revisions are counted, so you always know where you stand." },
  { title: "Deliver", body: "Pay the balance and the final files are yours to download, with full ownership." },
];

export const trustPoints = [
  {
    title: "You see every step",
    body: "Your client portal shows the current stage, what's next and what's been paid. No chasing for updates.",
  },
  {
    title: "Clear terms, in writing",
    body: "Deposit, timeline and number of revisions are stated on your quote before you pay anything. Deposits are non-refundable, and we say so up front.",
  },
  {
    title: "How revisions work",
    body: "Each package includes a set number of revision rounds. If you need more, we agree the price for an extra round with you before any work starts.",
  },
  {
    title: "You own the files",
    body: "Once the final invoice is paid, ownership of the final artwork transfers to you, including editable source files where agreed.",
  },
];

export type IndustryPage = {
  slug: "sports" | "fashion" | "corporate";
  industry: Industry;
  eyebrow: string;
  title: string;
  intro: string;
  forWho: string[];
  offers: { title: string; body: string }[];
  serviceSlugs: string[];
  cta: string;
};

export const industryPages: Record<IndustryPage["slug"], IndustryPage> = {
  sports: {
    slug: "sports",
    industry: "SPORTS",
    eyebrow: "Sports",
    title: "Look like a club that means business.",
    intro:
      "Rugby, hockey, pool, netball, football and more. We design the identity your players are proud to wear and your sponsors are proud to back.",
    forWho: ["Rugby", "Hockey", "Pool", "Football", "Netball", "Cricket", "School teams", "Leagues"],
    offers: [
      { title: "Crests & club identity", body: "A new crest or a careful refresh of the one you have, built to work on kit, flags and phone screens." },
      { title: "Kits", body: "Home, away and training kit designs, with mockups your committee can approve and files your manufacturer can use." },
      { title: "Match-day graphics", body: "Fixture, line-up, score and result templates your team can update in minutes." },
      { title: "Sponsor decks", body: "A clear, professional deck showing sponsors exactly where their brand appears and who sees it." },
    ],
    serviceSlugs: ["sports-kits", "brand-identity", "animation", "video-editing", "print", "social-content"],
    cta: "Get a quote for your club",
  },
  fashion: {
    slug: "fashion",
    industry: "FASHION",
    eyebrow: "Fashion",
    title: "Heritage craft. Street energy.",
    intro:
      "Identities, lookbooks and campaigns for labels that want to be taken seriously, whether you're launching your first drop or your tenth season.",
    forWho: ["Streetwear", "Tailoring", "Emerging labels", "Boutiques", "Accessories", "Slow fashion"],
    offers: [
      { title: "Label identity", body: "Wordmark, monogram, swing tags and packaging that feel considered from the first touch." },
      { title: "Lookbooks", body: "Art direction, shot lists and editorial layouts for print and screen." },
      { title: "Campaign assets", body: "Launch posts, stories and banners sized for every platform you sell on." },
      { title: "Line sheets", body: "Clean wholesale line sheets buyers can actually order from." },
    ],
    serviceSlugs: ["fashion-lookbook", "brand-identity", "video-editing", "animation", "print", "social-content"],
    cta: "Talk to us about your collection",
  },
  corporate: {
    slug: "corporate",
    industry: "CORPORATE",
    eyebrow: "Corporate brands",
    title: "Your name is established. Your social media should be too.",
    intro:
      "Many well-known brands have feeds that don't reflect their reputation: inconsistent posts, old templates, long gaps. We fix that calmly and properly, working within your existing brand guidelines.",
    forWho: ["Retail", "FMCG", "Food & bakery", "Financial services", "Hospitality", "Manufacturing"],
    offers: [
      { title: "Social media audit", body: "An honest written review of your channels: what's working, what isn't, and what to change first." },
      { title: "Content calendar", body: "A planned month of content tied to your campaigns, seasons and product launches." },
      { title: "Template library", body: "On-brand templates your in-house team can use without breaking the guidelines." },
      { title: "Brand refresh", body: "A careful update to your visual system, keeping the equity you've built over the years." },
    ],
    serviceSlugs: ["corporate-refresh", "social-content", "animation", "video-editing"],
    cta: "Request a social media audit",
  },
};
