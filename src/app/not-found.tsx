import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { Stamp } from "@/components/ui/Stamp";

export default function NotFound() {
  return (
    <Section grain className="text-center">
      <div className="flex flex-col items-center gap-6">
        <Stamp text="PAGE NOT FOUND · PAGE NOT FOUND · " center="404" size={160} />
        <h1 className="heading text-h1">Off the pitch.</h1>
        <p className="max-w-[40ch] text-muted">That page doesn&apos;t exist, or it has moved.</p>
        <Button href="/">Back to home</Button>
      </div>
    </Section>
  );
}
