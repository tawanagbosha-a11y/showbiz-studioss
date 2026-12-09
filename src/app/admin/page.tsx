import { redirect } from "next/navigation";

export default function AdminHome() {
  redirect("/admin/rates"); // admin dashboard arrives in Stage 7
}
