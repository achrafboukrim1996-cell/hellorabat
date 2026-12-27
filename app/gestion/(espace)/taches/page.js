import { addTask } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import TaskList from "@/components/gestion/TaskList";
import { Card, Field, Head, Save, Select } from "@/components/gestion/ui";
import { addDays, today } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";
import { listTasks, taskStaff } from "@/lib/server/tasks";

export const metadata = { title: "Tâches" };

export default async function Page() {
  const user = await requireUser("tasks");
  const now = today();
  const [tasks, staff, apartments] = await Promise.all([
    listTasks(user, now, addDays(now, 14)),
    taskStaff(),
    all("SELECT id, name FROM apartments WHERE status <> 'archived' ORDER BY position, id"),
  ]);
  return (
    <>
      <Head title="Tâches" />
      <Card title="À faire" note="Les arrivées, les départs et le ménage s’ajoutent seuls à chaque réservation. Voici les deux prochaines semaines."><TaskList tasks={tasks} user={user} staff={staff} /></Card>
      <Card side title="Ajouter une tâche">
        <ActionForm action={addTask} className="g-form" reset>
          <Field label="Tâche" name="title" required maxLength={200} wide />
          <Field label="Jour" name="day" type="date" defaultValue={now} required />
          <Select label="Appartement" name="apartment" options={[["", "Aucun"], ...apartments.map((a) => [a.id, a.name])]} />
          {user.role === "admin" && <Select label="Pour" name="user" options={[["", "Toute l’équipe"], ...staff.map((s) => [s.id, s.name])]} />}
          <Save>Ajouter</Save>
        </ActionForm>
      </Card>
    </>
  );
}
