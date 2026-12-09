import { processSteps } from "@/content/site-content";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";

export function ProcessSteps({ tone = "navy" as const }: { tone?: "navy" | "midnight" }) {
  return (
    <Section tone={tone} aria-labelledby="process-title">
      <SectionHeader id="process-title" eyebrow="How it works" title="Five steps, no guesswork." intro="The same clear process for every project, big or small." />
      <ol className="grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
        {processSteps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3 bg-midnight p-6">
            <span aria-hidden className="font-display text-5xl font-light italic text-electric">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="heading text-h3 text-ice"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
            <p className="text-sm text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
