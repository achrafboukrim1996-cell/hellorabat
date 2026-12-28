import { today } from "@/lib/dates";
import { log, requireUser } from "@/lib/server/auth";
import { fullBackup } from "@/lib/server/backup";

// The whole site in one file: for the owner only, it holds everybody's details
export async function GET() {
  const user = await requireUser("settings");
  const file = await fullBackup(() => log(user, "Sauvegarde du site téléchargée"));
  return new Response(file, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="hellorabat-${today()}.zip"`, "Cache-Control": "no-store" },
  });
}
