"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";

// A link between the pages of the site. The next page is asked for as soon as a finger touches the link or the pointer
// rests on it, so it is often there at the click. Left alone, Next.js would ask for every link in sight and get nothing.
// With prefetch={false}, nothing is asked for before the click.
export default function PageLink({ href, prefetch = true, ...props }) {
  const router = useRouter();
  const timer = useRef(null);
  const early = prefetch && {
    onPointerEnter: (e) => { timer.current = setTimeout(() => router.prefetch(href), e.pointerType === "mouse" ? 50 : 0); },
    onPointerLeave: (e) => { if (e.pointerType === "mouse") clearTimeout(timer.current); },
  };
  return <Link href={href} prefetch={false} {...early} {...props} />;
}
