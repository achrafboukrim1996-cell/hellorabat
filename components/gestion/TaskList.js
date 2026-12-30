import Link from "next/link";
import { assignTask, deleteTask, markPaid, toggleTask } from "@/app/gestion/actions";
import { today } from "@/lib/dates";
import { money } from "@/lib/pricing";
import ActionForm from "./ActionForm";
import Icon from "./Icon";
import { Empty, Tag, day } from "./ui";

const kinds = { arrival: "Arrivée", departure: "Départ", cleaning: "Ménage", other: "Tâche" };

export default function TaskList({ tasks, user, staff = [], empty = "Rien de prévu." }) {
  if (!tasks.length) return <Empty icon="tasks">{empty}</Empty>;
  const now = today();
  const days = [...new Set(tasks.map((t) => t.day))];
  const admin = user.role === "admin";

  return days.map((date) => (
    <section key={date} className="g-day">
      <h3>{date === now ? "Aujourd’hui" : day(date)}{date < now && <Tag tone="late">En retard</Tag>}</h3>
      <ul className="g-tasks">
        {tasks.filter((t) => t.day === date).map((t) => {
          const name = `${kinds[t.kind]}${t.apartment ? `, ${t.apartment}` : ""}`;
          return (
            <li key={t.id} className={t.done_at ? "is-done" : !admin && ["departure", "cleaning"].includes(t.kind) ? "is-short" : ""}>
              <span className="g-kind"><Icon name={t.kind === "other" ? "tasks" : t.kind} /></span>
              <div>
                <p><strong>{admin && t.booking_id ? <Link href={`/gestion/reservations/${t.booking_id}`}>{name}</Link> : name}</strong></p>
                {t.title && <p>{t.title}</p>}
                {t.kind === "arrival" && <p>{t.guest_name}, {t.guests} pers.{t.guest_phone && <> <a href={`tel:${t.guest_phone.replace(/[^\d+]/g, "")}`}>{t.guest_phone}</a></>}</p>}
                {t.kind === "arrival" && t.address && <p className="g-soft">{t.address}</p>}
                {t.kind === "arrival" && (t.paid ? <p className="g-soft">Déjà réglé</p> : (
                  <ActionForm action={markPaid.bind(null, t.booking_id, true)} ask={`${money(t.total)} reçus ? La réservation de ${t.guest_name} sera marquée comme réglée.`} className="g-row">
                    <span>{t.payment === "cash" ? "À encaisser" : "Virement attendu"} : <strong>{money(t.total)}</strong></span><button className="g-link">Marquer comme réglé</button>
                  </ActionForm>
                ))}
                {t.done_at && <p className="g-soft">Fait par {t.done_name}</p>}
                {!t.done_at && t.person && !admin && <p className="g-soft">Pour {t.person}</p>}
              </div>
              <div className="g-row">
                {t.kind === "other" && <ActionForm action={deleteTask.bind(null, t.id)} ask="Supprimer cette tâche ?"><button className="g-chip is-icon is-danger" aria-label={`Supprimer la tâche ${t.title}`} title="Supprimer"><Icon name="trash" /></button></ActionForm>}
                {admin && !t.done_at && (
                  <ActionForm action={assignTask.bind(null, t.id)} className="g-inline" auto>
                    <select name="user" defaultValue={t.user_id ?? ""} aria-label={`Confier à : ${name}`}><option value="">Pour tous</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                  </ActionForm>
                )}
                <ActionForm action={toggleTask.bind(null, t.id)}><button className={t.done_at || admin ? "g-chip" : "btn g-btn"}>{t.done_at ? "À refaire" : "C’est fait"}</button></ActionForm>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
