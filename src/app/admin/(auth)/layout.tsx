import { Section } from "@/components/ui/Section";

export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return <Section grain><div className="max-w-xl">{children}</div></Section>;
}
