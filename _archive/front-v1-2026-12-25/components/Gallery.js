"use client";
import { useRef } from "react";
import { Close } from "./Icons";
import Photo from "./Photo";

const ID = "galerie";

export function GalleryButton({ label, className }) {
  const open = () => {
    const dialog = document.getElementById(ID);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  return <button type="button" className={className} onClick={open}>{label}</button>;
}

// Full photo tour in a full-screen dialog, opened by any GalleryButton on the page
export default function Gallery({ title, closeLabel, photos }) {
  const dialog = useRef(null);

  return (
    <dialog ref={dialog} id={ID} className="gallery" aria-label={title}>
      <div className="gallery-head">
        <p className="t-heading">{title}</p>
        <button type="button" className="icon-btn" aria-label={closeLabel} onClick={() => dialog.current.close()}><Close /></button>
      </div>
      <ul>
        {photos.map((p) => (
          <li key={p.id} className={p.width > p.height ? "is-wide" : ""}>
            <Photo photo={p} alt={p.caption ? "" : title} sizes={p.width > p.height ? "(min-width: 1200px) 1136px, 100vw" : "(min-width: 1200px) 560px, (min-width: 640px) 50vw, 100vw"} />
            {p.caption && <p dir="auto">{p.caption}</p>}
          </li>
        ))}
      </ul>
    </dialog>
  );
}
