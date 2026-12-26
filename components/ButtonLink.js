"use client";
import Link, { useLinkStatus } from "next/link";

function Going() {
  return useLinkStatus().pending && <i className="going" aria-hidden="true" />;
}

// A link that looks like a button, and shows that the next page is on its way
export default function ButtonLink({ className = "btn", children, ...props }) {
  return <Link className={className} {...props}>{children}<Going /></Link>;
}
