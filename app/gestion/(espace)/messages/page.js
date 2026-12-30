import { deleteMessage, toggleMessage } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import Icon from "@/components/gestion/Icon";
import { Empty, Head, moment } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";
import { whatsappUrl } from "@/lib/server/settings";

export const metadata = { title: "Messages" };

function Reply({ contact }) {
  if (contact.includes("@")) return <a className="g-chip" href={`mailto:${contact}`}><Icon name="mail" />{contact}</a>;
  const number = contact.replace(/[^\d+]/g, "").replace(/^0(?=[5-7]\d{8}$)/, "+212");
  if (number.length < 9) return contact;
  return <><a className="g-chip" href={`tel:${number}`}><Icon name="phone" />{contact}</a><a className="g-chip" href={whatsappUrl(number)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />WhatsApp</a></>;
}

export default async function Page() {
  const user = await requireUser("messages");
  const messages = await all("SELECT * FROM messages ORDER BY read_at IS NOT NULL, id DESC LIMIT 200");
  return (
    <>
      <Head title="Messages" />
      {messages.length === 0 && <Empty icon="messages">Aucun message.</Empty>}
      <ul className="g-messages">
        {messages.map((m) => (
          <li key={m.id} className={m.read_at ? "is-read" : ""}>
            <p className="g-from"><strong>{m.name}</strong>{!m.read_at && <span className="g-hidden"> : nouveau message</span>}<span className="g-soft">{moment(m.created_at)}</span></p>
            <p className="g-quote" dir="auto">{m.body}</p>
            <div className="g-chips">
              <Reply contact={m.contact} />
              <ActionForm action={toggleMessage.bind(null, m.id)}><button className="g-chip">{m.read_at ? "Marquer non lu" : "Marquer comme lu"}</button></ActionForm>
              {user.role === "admin" && <ActionForm className="is-last" action={deleteMessage.bind(null, m.id)} ask="Supprimer ce message ?"><button className="g-chip is-icon is-danger" aria-label={`Supprimer le message de ${m.name}`} title="Supprimer"><Icon name="trash" /></button></ActionForm>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
