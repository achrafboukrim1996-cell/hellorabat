"use client";

// Filters that apply as soon as a value changes
export default function AutoForm({ className, children }) {
  return <form className={className} onChange={(e) => e.currentTarget.requestSubmit()}>{children}</form>;
}
