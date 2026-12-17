import type { Metadata } from "next";
import { AdminNav } from "./AdminNav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="border-t-4 border-warning">
      <p className="container-site py-2 text-xs font-semibold text-warning">
        Admin · temporary password login. Accounts with 2FA arrive in Stage 7.
      </p>
      <AdminNav />
      {children}
    </div>
  );
}
