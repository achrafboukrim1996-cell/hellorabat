import { redirect } from "next/navigation";
import { teamDoor } from "@/lib/server/auth";

// The old address of the login page, kept for the links people saved
export default function Page() {
  redirect(teamDoor);
}
