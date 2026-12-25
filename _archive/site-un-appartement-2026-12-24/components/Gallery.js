"use client";
import Image from "next/image";
import { useRef } from "react";
import { Close } from "./Icons";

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
export default function Gallery({ title, closeLabel, items }) {
  const dialog = useRef(null);

  return (
    <dialog ref={dialog} id={ID} className="gallery" aria-label={title}>
      <div className="gallery-head">
        <p className="t-heading">{title}</p>
        <button type="button" className="icon-btn" aria-label={closeLabel} onClick={() => dialog.current.close()}><Close /></button>
      </div>
      <ul>
        {items.map((it) => (
          <li key={it.caption} className={it.photo.width > it.photo.height ? "is-wide" : ""}>
            <Image src={it.photo} alt="" placeholder="blur" sizes={it.photo.width > it.photo.height ? "(min-width: 1200px) 1136px, 100vw" : "(min-width: 1200px) 560px, (min-width: 640px) 50vw, 100vw"} />
            <p>{it.caption}</p>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
