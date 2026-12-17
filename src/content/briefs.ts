// Guided brief questions per service. Edit freely: answers are stored as JSON by question id,
// so adding or rewording questions never breaks old briefs.

export type BriefQuestion = {
  id: string;
  label: string;
  hint?: string;
  type: "text" | "textarea" | "select" | "color";
  options?: string[];
  required?: boolean;
};

export type BriefSection = { title: string; questions: BriefQuestion[] };

const GENERAL: BriefSection = {
  title: "The basics",
  questions: [
    { id: "goal", label: "What do you want this project to achieve?", type: "textarea", required: true, hint: "e.g. look professional for sponsors, launch our new season, sell the new collection" },
    { id: "audience", label: "Who is it for?", type: "text", hint: "e.g. fans aged 16–35, corporate buyers, Instagram followers" },
    { id: "deadline", label: "Any fixed date we must hit?", type: "text", hint: "e.g. first match 14 Feb, launch event, print shop deadline" },
    { id: "references", label: "Designs you like (links or names) and why", type: "textarea", hint: "You can also upload reference images below." },
    { id: "avoid", label: "Anything to avoid?", type: "textarea", hint: "Colours, styles, words, competitors' looks…" },
  ],
};

export const BRIEFS: Record<string, BriefSection> = {
  "sports-kits": {
    title: "Team kit & graphics",
    questions: [
      { id: "club", label: "Club or team name (exactly as it should appear)", type: "text", required: true },
      { id: "sport", label: "Sport", type: "select", required: true, options: ["Rugby", "Football", "Hockey", "Netball", "Cricket", "Basketball", "Athletics", "Other"] },
      { id: "colourPrimary", label: "Main kit colour", type: "color" },
      { id: "colourSecondary", label: "Second kit colour", type: "color" },
      { id: "sponsors", label: "Sponsors and where their logos go", type: "textarea", hint: "e.g. Main sponsor on the chest, kit maker on the right sleeve. Please upload sponsor logos below." },
      { id: "kitItems", label: "Which items?", type: "textarea", hint: "Home / away / training tops, shorts, socks, tracksuits, match-day posters…" },
      { id: "names", label: "Player names and numbers needed?", type: "select", options: ["No", "Yes, I'll send a list", "Numbers only"] },
      { id: "maker", label: "Who prints or makes the kit?", type: "text", hint: "So we can supply files in their template" },
    ],
  },
  "brand-identity": {
    title: "Logo & brand identity",
    questions: [
      { id: "name", label: "Business name (exactly as it should appear)", type: "text", required: true },
      { id: "tagline", label: "Tagline or slogan, if any", type: "text" },
      { id: "about", label: "What do you do, in one or two sentences?", type: "textarea", required: true },
      { id: "words", label: "Three words that should describe your brand", type: "text", hint: "e.g. bold, local, premium" },
      { id: "colourLike", label: "A colour you like", type: "color" },
      { id: "usage", label: "Where will the logo mostly be seen?", type: "textarea", hint: "Shop sign, Instagram, uniforms, packaging, vehicles…" },
    ],
  },
  print: {
    title: "Posters, flyers & print",
    questions: [
      { id: "size", label: "Size / format", type: "select", options: ["A4", "A3", "A2", "A5 flyer", "Social media only", "Banner (give size below)", "Other"], required: true },
      { id: "sizeOther", label: "Exact size, if not listed", type: "text", hint: "e.g. 3m x 1m pull-up banner" },
      { id: "text", label: "All the text that must appear", type: "textarea", required: true, hint: "Event name, date, time, venue, prices, contact details" },
      { id: "printing", label: "Printed or digital?", type: "select", options: ["Printed", "Digital only", "Both"] },
    ],
  },
  animation: {
    title: "Custom animation",
    questions: [
      { id: "length", label: "How long?", type: "select", options: ["Up to 5 seconds", "5–15 seconds", "15–30 seconds", "Longer (tell us below)"], required: true },
      { id: "where", label: "Where will it play?", type: "textarea", hint: "Instagram reel, stadium screen, YouTube intro, presentation…" },
      { id: "story", label: "What should happen in it?", type: "textarea", hint: "e.g. logo builds from sparks, then the match date appears" },
      { id: "sound", label: "Sound?", type: "select", options: ["No sound", "Music (we choose)", "Music (you supply)", "Voice-over"] },
    ],
  },
  "video-editing": {
    title: "Video editing",
    questions: [
      { id: "footage", label: "How much raw footage?", type: "text", required: true, hint: "e.g. 2 hours from 3 cameras" },
      { id: "final", label: "How long should the finished video be?", type: "text" },
      { id: "platform", label: "Where will it be posted?", type: "text", hint: "YouTube, Instagram, TV, event screen…" },
      { id: "style", label: "Style, pace and any videos you like", type: "textarea" },
      { id: "extras", label: "Captions, music, colour grading, graphics?", type: "textarea" },
      { id: "delivery", label: "How will you get the footage to us?", type: "select", options: ["Google Drive / Dropbox link", "WeTransfer", "Hard drive drop-off in Harare", "Upload here (small files)"] },
    ],
  },
  "social-content": {
    title: "Social media content",
    questions: [
      { id: "platforms", label: "Which platforms?", type: "text", required: true, hint: "Instagram, TikTok, Facebook, LinkedIn, X" },
      { id: "volume", label: "How many posts per month?", type: "text" },
      { id: "tone", label: "Tone of voice", type: "select", options: ["Hype / energetic", "Premium / calm", "Friendly / local", "Corporate / formal"] },
      { id: "handles", label: "Your account handles", type: "text" },
    ],
  },
  "fashion-lookbook": {
    title: "Fashion lookbook",
    questions: [
      { id: "collection", label: "Collection name", type: "text", required: true },
      { id: "looks", label: "How many looks / pieces?", type: "text" },
      { id: "mood", label: "Mood and story of the collection", type: "textarea" },
      { id: "photos", label: "Are the photos already shot?", type: "select", options: ["Yes, I'll send them", "No, we need a shoot", "Some of them"] },
      { id: "format", label: "Print, PDF, website or social?", type: "text" },
    ],
  },
  "corporate-refresh": {
    title: "Corporate brand refresh",
    questions: [
      { id: "company", label: "Company name", type: "text", required: true },
      { id: "problem", label: "What isn't working with the current brand?", type: "textarea", required: true },
      { id: "keep", label: "What must stay the same?", type: "textarea", hint: "Name, colours, the logo's shape…" },
      { id: "deliverables", label: "What do you need refreshed?", type: "textarea", hint: "Logo, letterheads, presentation template, signage, email signature…" },
      { id: "approvers", label: "Who signs off the design?", type: "text", hint: "So we can plan review rounds" },
    ],
  },
};

export type KeyedSection = BriefSection & { key: string };

/** Sections for a project: the basics plus one section per service. */
export function briefSectionsFor(serviceSlugs: string[]): KeyedSection[] {
  return [{ ...GENERAL, key: "general" }, ...serviceSlugs.flatMap((s) => (BRIEFS[s] ? [{ ...BRIEFS[s], key: s }] : []))];
}

/** Answers are stored as { general: { goal: "..." }, "sports-kits": { club: "..." } }. */
export type BriefAnswers = Record<string, Record<string, string>>;

export const briefFieldName = (sectionKey: string, questionId: string) => `q__${sectionKey}__${questionId}`;
