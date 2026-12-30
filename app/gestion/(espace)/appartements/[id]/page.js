import Link from "next/link";
import { notFound } from "next/navigation";
import { addBlock, addSeason, deleteApartment, deleteSeason, removeBlock, saveIcal, saveInfo, savePrices, saveWelcome, setStatus } from "@/app/gestion/actions";
import CopyField from "@/components/Copy";
import ActionForm from "@/components/gestion/ActionForm";
import PhotoManager from "@/components/gestion/PhotoManager";
import { Area, Card, Empty, Field, Head, Save, Tag, day, moment } from "@/components/gestion/ui";
import { today } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { money } from "@/lib/pricing";
import { getApartment, listBlocks, stayInfo } from "@/lib/server/apartments";
import { requireUser } from "@/lib/server/auth";
import { publicAddress } from "@/lib/server/referral";

const tabs = [["infos", "Fiche"], ["photos", "Photos"], ["prix", "Prix"], ["dates", "Dates et Airbnb"]];

export const metadata = { title: "Appartement" };

async function Infos({ a }) {
  const t = getDict("fr");
  const { access, leaving, wifi_name, wifi_password } = await stayInfo(a.id);
  const number = (label, name, max = 20) => <Field label={label} name={name} type="number" min="0" max={max} defaultValue={a[name]} required />;
  const checks = (title, key) => (
    <fieldset className="g-checks">
      <legend>{title}</legend>
      {Object.entries(t[key]).map(([k, label]) => <label key={k}><input type="checkbox" name={key} value={k} defaultChecked={a[key].includes(k)} /><span>{label}</span></label>)}
    </fieldset>
  );
  return (
    <>
      <p className="g-note">Chaque changement s’enregistre tout seul.</p>
      <ActionForm action={saveInfo.bind(null, a.id)} live>
        <Card side title="Nom et adresse">
          <div className="g-form">
            <Field label="Nom" name="name" defaultValue={a.name} required maxLength={80} wide />
            <Field label="Ville" name="city" defaultValue={a.city} required maxLength={60} />
            <Field label="Quartier" name="district" defaultValue={a.district} maxLength={60} />
            <Field label="Adresse" name="address" defaultValue={a.address} maxLength={160} hint="Affichée sur la page de l’appartement." wide />
            <Field label="Position sur la carte" name="place" defaultValue={a.lat === null ? "" : `${a.lat}, ${a.lng}`} placeholder="https://maps.app.goo.gl/…" hint="Collez le lien Google Maps de l’immeuble (Partager, puis Copier le lien)." wide />
          </div>
        </Card>
        <Card side title="Capacité">
          <div className="g-form is-tight">
            {number("Voyageurs", "capacity", 30)}{number("Chambres (0 pour un studio)", "bedrooms")}{number("Lits doubles", "beds_double")}{number("Lits simples", "beds_single")}{number("Canapés convertibles", "beds_sofa")}{number("Salles de bain", "bathrooms")}
            <Field label="Étage (0 pour le rez-de-chaussée)" name="floor" type="number" min="0" max="60" defaultValue={a.floor ?? ""} />
            <Field label="Arrivée à partir de" name="check_in" defaultValue={a.check_in} placeholder="15 h" maxLength={20} />
            <Field label="Départ avant" name="check_out" defaultValue={a.check_out} placeholder="11 h" maxLength={20} />
          </div>
        </Card>
        <Card side title="Description" note="Le français suffit pour commencer. Sans traduction, les visiteurs étrangers voient le texte anglais, sinon le texte français.">
          <div className="g-form">
            <Area label="Français" name="description_fr" defaultValue={a.description.fr} maxLength={4000} />
          </div>
          <details className="g-more">
            <summary>Traductions : anglais, espagnol, arabe</summary>
            <div className="g-form">
              <Area label="Anglais" name="description_en" lang="en" defaultValue={a.description.en} maxLength={4000} />
              <Area label="Espagnol" name="description_es" lang="es" defaultValue={a.description.es} maxLength={4000} />
              <Area label="Arabe" name="description_ar" lang="ar" dir="rtl" defaultValue={a.description.ar} maxLength={4000} />
            </div>
          </details>
        </Card>
        <Card side title="Équipements et règles">{checks("Compris", "amenities")}{checks("Règles", "rules")}</Card>
      </ActionForm>
      <Card side id="accueil" title="Accueil du client" note="Envoyé par e-mail deux jours avant l’arrivée, puis la veille du départ. Rien de tout cela n’apparaît sur le site.">
        <ActionForm action={saveWelcome.bind(null, a.id)} className="g-form" live>
          <Area label="Comment entrer" name="access_fr" defaultValue={access.fr} maxLength={1500} placeholder="Étage, porte, code ou remise des clés" hint="Sans ce texte, l’e-mail d’arrivée ne part pas." />
          <Field label="Nom du Wi-Fi" name="wifi_name" defaultValue={wifi_name} autoComplete="off" maxLength={80} />
          <Field label="Mot de passe du Wi-Fi" name="wifi_password" defaultValue={wifi_password} autoComplete="off" maxLength={80} />
          <Area label="Avant de partir" name="leaving_fr" defaultValue={leaving.fr} maxLength={1500} placeholder="Clés, poubelles, fenêtres" hint={a.check_out ? undefined : "Remplissez aussi « Départ avant » plus haut : sans l’heure, l’e-mail de départ ne part pas."} />
          <details className="g-more is-wide">
            <summary>Traduction en anglais</summary>
            <div className="g-form">
              <Area label="Comment entrer, en anglais" name="access_en" lang="en" defaultValue={access.en} maxLength={1500} />
              <Area label="Avant de partir, en anglais" name="leaving_en" lang="en" defaultValue={leaving.en} maxLength={1500} />
            </div>
          </details>
        </ActionForm>
      </Card>
      <Card side title="Supprimer" note="Un appartement qui a déjà eu des réservations ou un taux de commission est archivé, pour garder vos comptes.">
        <ActionForm action={deleteApartment.bind(null, a.id)} ask={`Supprimer ${a.name} ? Ses photos et ses prix sont effacés. S’il a déjà eu des réservations, il est seulement archivé.`}><button className="g-link is-danger">Supprimer cet appartement</button></ActionForm>
      </Card>
    </>
  );
}

function Prices({ a }) {
  const amount = (label, name, hint) => <Field label={label} name={name} unit="DH" inputMode="numeric" defaultValue={a[name] ?? ""} hint={hint} />;
  return (
    <>
      <Card side title="Prix de base" note="En dirhams, sans centimes.">
        <ActionForm action={savePrices.bind(null, a.id)} className="g-form">
          {amount("Prix par nuit", "price")}
          {amount("Nuits du vendredi et du samedi", "price_weekend", "Vide : le même prix que les autres nuits.")}
          {amount("Prix par mois, pour les longs séjours", "price_month", "Vide : les longs séjours se demandent par message.")}
          {amount("Frais de ménage, par séjour", "cleaning")}
          <Field label="Séjour minimum" unit="nuits" name="min_nights" type="number" min="1" max="365" defaultValue={a.min_nights} required />
          <Save />
        </ActionForm>
      </Card>
      <Card side title="Prix par période" note="Pour l’été, les fêtes ou un événement. Si deux périodes se croisent, la dernière ajoutée s’applique.">
        {a.seasons.length > 0 && (
          <ul className="g-plain">
            {a.seasons.map((s) => (
              <li key={s.id}>
                <span><strong>{s.name}</strong>, de la nuit du {day(s.first_day)} à celle du {day(s.last_day)} : {money(s.price)}{s.price_weekend ? `, ${money(s.price_weekend)} le week-end` : ""}{s.last_day < today() && <Tag tone="off">Terminée</Tag>}</span>
                <ActionForm action={deleteSeason.bind(null, s.id)} ask={`Supprimer la période ${s.name} ?`}><button className="g-link is-danger">Supprimer</button></ActionForm>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addSeason.bind(null, a.id)} className="g-form" reset>
          <Field label="Nom de la période" name="name" placeholder="Été" required maxLength={60} wide />
          <Field label="Première nuit" name="first_day" type="date" required />
          <Field label="Dernière nuit" name="last_day" type="date" required />
          <Field label="Prix par nuit" unit="DH" name="price" inputMode="numeric" required />
          <Field label="Vendredi et samedi" unit="DH" name="price_weekend" inputMode="numeric" hint="Vide : le même prix." />
          <Save>Ajouter la période</Save>
        </ActionForm>
      </Card>
    </>
  );
}

async function Dates({ a }) {
  const blocks = await listBlocks(a.id);
  const feed = `${await publicAddress()}/api/calendrier/${a.ical_token}.ics`;
  return (
    <>
      <Card side title="Bloquer des dates" note="Pour des travaux, un séjour personnel ou une réservation prise ailleurs.">
        {blocks.length > 0 && (
          <ul className="g-plain">
            {blocks.map((b) => (
              <li key={b.id}><span>Du {day(b.first_night)} au {day(b.free_day)}{b.note && `, ${b.note}`}</span><ActionForm action={removeBlock.bind(null, b.id)} ask="Débloquer ces dates ?"><button className="g-link is-danger">Débloquer</button></ActionForm></li>
            ))}
          </ul>
        )}
        <ActionForm action={addBlock.bind(null, a.id)} className="g-form" reset>
          <Field label="Première nuit bloquée" name="from" type="date" min={today()} required />
          <Field label="De nouveau libre le" name="to" type="date" min={today()} required />
          <Field label="Raison (visible par l’équipe)" name="note" maxLength={120} wide />
          <Save>Bloquer</Save>
        </ActionForm>
      </Card>
      <Card side title="D’Airbnb vers le site" note="Dans Airbnb : Calendrier, Disponibilité, Connecter des calendriers, Exporter. Collez le lien ici. Il est relu tous les quarts d’heure et avant chaque réservation.">
        <ActionForm action={saveIcal.bind(null, a.id)} className="g-form"><Field label="Lien du calendrier Airbnb" name="ical_url" type="url" defaultValue={a.ical_url} placeholder="https://www.airbnb.com/calendar/ical/…" wide /><Save /></ActionForm>
        {a.ical_url && a.ical_synced_at && <p className="g-note">{a.ical_error ? `Problème au dernier essai : ${a.ical_error}.` : "Calendrier lu correctement."} {moment(a.ical_synced_at)}</p>}
      </Card>
      <Card side title="Du site vers Airbnb" note="Dans Airbnb, au même endroit, choisissez Importer et collez ce lien. Airbnb le relit toutes les quelques heures.">
        <p><CopyField text={feed} /></p>
      </Card>
    </>
  );
}

// What is left to do before the apartment can go on the site
function Publish({ a }) {
  const steps = [
    ["photos", "Ajouter des photos", a.photos.length > 0],
    ["prix", "Donner un prix", Boolean(a.price)],
    ["infos", "Compléter la fiche", Boolean(a.description.fr && a.amenities.length)],
  ];
  return (
    <section className="g-card g-publish">
      <div>
        <h2>Pas encore sur le site</h2>
        <ol>{steps.map(([tab, label, done]) => <li key={tab} className={done ? "is-done" : ""}><Link href={`?onglet=${tab}`}>{label}</Link>{done && <span className="g-hidden"> : fait</span>}</li>)}</ol>
      </div>
      <ActionForm action={setStatus.bind(null, a.id, "online")} ask={a.price ? "" : "Mettre en ligne sans prix ? Les visiteurs ne pourront pas réserver en ligne."}><button className="btn g-btn">Mettre en ligne</button></ActionForm>
    </section>
  );
}

export default async function Page({ params, searchParams }) {
  await requireUser("apartments");
  const a = await getApartment((await params).id);
  if (!a) notFound();
  const asked = (await searchParams).onglet;
  const tab = tabs.some(([k]) => k === asked) ? asked : "infos";

  return (
    <>
      <Head title={a.name} back={{ href: "/gestion/appartements", label: "Appartements" }}>
        {a.status === "online" && (
          <>
            <Tag tone="good">En ligne</Tag>
            {a.photos.length > 0 && <a className="g-link" href={`/appartements/${a.slug}`} target="_blank">Voir sur le site</a>}
            <ActionForm action={setStatus.bind(null, a.id, "draft")} ask={`Retirer ${a.name} du site ? Vous pourrez le remettre quand vous voulez.`}><button className="g-link">Retirer du site</button></ActionForm>
          </>
        )}
      </Head>
      {a.status !== "online" && <Publish key={a.photos.length > 0} a={a} />}
      <nav className="g-tabs" aria-label="Appartement">{tabs.map(([k, label]) => <Link key={k} href={`?onglet=${k}`} aria-current={k === tab ? "page" : undefined}>{label}</Link>)}</nav>
      {tab === "infos" && <Infos a={a} />}
      {tab === "photos" && <Card note={a.photos.length ? "La première photo sert de couverture." : ""}>{!a.photos.length && <Empty>Pas encore de photo.</Empty>}<PhotoManager apartmentId={a.id} photos={a.photos} /></Card>}
      {tab === "prix" && <Prices a={a} />}
      {tab === "dates" && <Dates a={a} />}
    </>
  );
}
