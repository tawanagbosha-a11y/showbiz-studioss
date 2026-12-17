import { redirect } from "next/navigation";

export default function AdminHome() {
  redirect("/admin/leads"); // admin dashboard arrives in Stage 7
}
