import { Suspense } from "react";
import { signOutEverywhere } from "@/app/actions/portal";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { requireClient } from "@/lib/portal/auth";
import { ChangePasswordForm, TwoFactorOffForm, TwoFactorSetupForm } from "../AuthForms";
import { PortalFrame } from "../PortalFrame";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

async function Security({ searchParams }: { searchParams: PageProps<"/portal/security">["searchParams"] }) {
  const [{ user, client }, sp] = await Promise.all([requireClient(), searchParams]);
  const sessions = await db.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } });
  return (
    <PortalFrame clientId={client.clientId} active="security">
      <div className="max-w-2xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Security." intro={`Signed in as ${user.email}.`} />
        {sp["backup-used"] && (
          <p role="status" className="mb-8 rounded-sm border border-electric bg-royal/40 p-4 text-sm text-mist">
            You signed in with a backup code. You have {user.recoveryCodeHashes.length} left. If your phone is lost, turn two-step sign-in off and on again to get new codes.
          </p>
        )}

        <section aria-labelledby="pw-h" className="mb-12 rounded-sm border border-line bg-midnight p-6">
          <h2 id="pw-h" className="heading mb-2 text-h3 text-sky">Password</h2>
          <p className="mb-5 text-sm text-muted">
            {user.passwordHash
              ? `Last changed ${user.passwordChangedAt ? date.format(user.passwordChangedAt) : "a while ago"}.`
              : "Optional. Without one, you sign in with a one-time email link."}
          </p>
          <ChangePasswordForm hasPassword={!!user.passwordHash} />
        </section>

        <section aria-labelledby="tfa-h" className="mb-12 rounded-sm border border-line bg-midnight p-6">
          <h2 id="tfa-h" className="heading mb-2 text-h3 text-sky">Two-step sign-in</h2>
          <p className="mb-5 text-sm text-muted">
            {user.twoFactorEnabledAt
              ? `On since ${date.format(user.twoFactorEnabledAt)}. ${user.recoveryCodeHashes.length} backup codes left.`
              : "Optional extra safety: after your password or email link, you also enter a code from an app on your phone."}
          </p>
          {user.twoFactorEnabledAt ? <TwoFactorOffForm /> : <TwoFactorSetupForm />}
        </section>

        <section aria-labelledby="dev-h" className="rounded-sm border border-line bg-midnight p-6">
          <h2 id="dev-h" className="heading mb-2 text-h3 text-sky">Devices</h2>
          <p className="mb-5 text-sm text-muted">Signed in on {sessions} device{sessions === 1 ? "" : "s"}. Lost a phone or used a shared computer? Sign out everywhere.</p>
          <form action={signOutEverywhere}><Button type="submit" variant="secondary">Sign out everywhere</Button></form>
        </section>
      </div>
    </PortalFrame>
  );
}

export default function SecurityPage(props: PageProps<"/portal/security">) {
  return <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading…</p></Section>}><Security searchParams={props.searchParams} /></Suspense>;
}
