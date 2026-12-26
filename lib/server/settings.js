import { cache } from "react";
import { all, tx } from "./db";

const empty = { whatsapp: "", email: "", phone: "", bank: "", referral_days: "" };

export const getSettings = cache(async () => {
  const rows = await all("SELECT key, value FROM settings");
  return { ...empty, ...Object.fromEntries(rows.filter((r) => r.key in empty).map((r) => [r.key, r.value])) };
});

// Only the ones given change
export const saveSettings = (values) =>
  tx(async (q) => {
    for (const key of Object.keys(empty).filter((k) => k in values)) {
      await q.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, values[key]);
    }
  });

// WhatsApp needs the country code: 06 12 34 56 78 becomes +212612345678
export const fullNumber = (number) => number.replace(/[^\d+]/g, "").replace(/^00/, "+").replace(/^0(?=[5-7]\d{8}$)/, "+212");

export const whatsappUrl = (number, text = "") => `https://wa.me/${number.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
