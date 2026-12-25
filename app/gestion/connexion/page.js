import { redirect } from "next/navigation";

// The old address of the login page, kept for the links people saved
export default function Page() {
  redirect("/connexion");
}
