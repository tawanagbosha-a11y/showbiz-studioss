import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin/session";
import { adminSignOut } from "../(auth)/actions";
import { AdminNav } from "./AdminNav";
import { Toast } from "./Toast";

async function Bar() {
  const admin = await requireAdmin();
  return (
    <div className="container-site flex flex-wrap items-center justify-between gap-3 py-2 text-xs text-muted">
      <span>Signed in as <strong className="text-sky">{admin.name ?? admin.email}</strong> · signs out after 30 min idle</span>
      <form action={adminSignOut}><button className="font-bold uppercase tracking-widest hover:text-ice">Sign out</button></form>
    </div>
  );
}

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="h-8" />}><Bar /></Suspense>
      <Suspense fallback={<div className="h-10" />}><AdminNav /></Suspense>
      {children}
      <Toast />
    </>
  );
}
