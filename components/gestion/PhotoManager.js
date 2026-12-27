"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { deletePhoto, orderPhotos, saveCaption } from "@/app/gestion/actions";
import ActionForm from "./ActionForm";

// The server makes each size of a photo the first time it is asked for. Asking here, without downloading the result,
// spares the first visitors that wait.
async function prepare(added) {
  for (const src of added) {
    for (const width of [828, 420, 640, 1280]) {
      const res = await fetch(`/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`, { headers: { accept: "image/webp" }, priority: "low" }).catch(() => null);
      res?.body?.cancel();
    }
  }
}

// The first photo is the cover. New ones are sent one by one, so a bad file never blocks the others.
export default function PhotoManager({ apartmentId, photos }) {
  const router = useRouter();
  const input = useRef(null);
  const [progress, setProgress] = useState(null);
  const [problems, setProblems] = useState([]);
  const [moving, startMoving] = useTransition();
  const [list, setList] = useOptimistic(photos);

  async function send(files) {
    if (progress || !files.length) return;
    const failed = [], added = [];
    for (const [i, file] of files.entries()) {
      setProgress({ at: i + 1, of: files.length });
      try {
        const res = await fetch(`/api/gestion/photos?appartement=${apartmentId}`, { method: "POST", body: file });
        const { error, src } = await res.json();
        if (res.ok) added.push(src);
        else failed.push(`${file.name} : ${error}`);
      } catch {
        failed.push(`${file.name} : connexion interrompue, réessayez.`);
      }
    }
    setProblems(failed);
    setProgress(null);
    input.current.value = "";
    router.refresh();
    prepare(added);
  }

  function move(from, to) {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    startMoving(async () => {
      setList(next);
      await orderPhotos(apartmentId, next.map((p) => p.id));
    });
  }

  return (
    <div>
      <label
        className="g-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          send([...e.dataTransfer.files]);
        }}
      >
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.heic,.heif" multiple disabled={Boolean(progress)} onChange={(e) => send([...e.target.files])} />
        <strong>{progress ? `Envoi de la photo ${progress.at} sur ${progress.of}…` : "Ajouter des photos"}</strong>
        <span>Choisissez-en plusieurs à la fois, depuis le téléphone ou l’ordinateur.</span>
      </label>
      <div role="status">{problems.map((p) => <p key={p} className="g-state is-error">{p}</p>)}</div>

      <ul className="g-photos" aria-busy={moving}>
        {list.map((p, i) => (
          <li key={p.id}>
            <div className="g-photo">
              <Image src={p.src} alt={p.caption.fr || `Photo ${i + 1}`} fill sizes="320px" />
              {i === 0 && <span className="g-tag">Couverture</span>}
            </div>
            <div className="g-row">
              <button type="button" className="g-link" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Avancer la photo ${i + 1}`}>← Avancer</button>
              <button type="button" className="g-link" disabled={i === list.length - 1} onClick={() => move(i, i + 1)} aria-label={`Reculer la photo ${i + 1}`}>Reculer →</button>
              {i > 0 && <button type="button" className="g-link" onClick={() => move(i, 0)}>Mettre en couverture</button>}
            </div>
            <ActionForm action={saveCaption.bind(null, p.id)} className="g-caption">
              <input name="fr" defaultValue={p.caption.fr} placeholder="Légende en français" aria-label={`Légende en français, photo ${i + 1}`} maxLength={200} />
              <input name="en" defaultValue={p.caption.en} placeholder="Légende en anglais" aria-label={`Légende en anglais, photo ${i + 1}`} maxLength={200} />
              <button className="g-link">Enregistrer la légende</button>
            </ActionForm>
            <ActionForm action={deletePhoto.bind(null, p.id)} ask="Supprimer cette photo ?"><button className="g-link is-danger">Supprimer</button></ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
