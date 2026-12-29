import { cache } from "react";
import { all, tx } from "./db";

// Until the owner saves something else in the settings
const initial = { whatsapp: "+212615770179", email: "", phone: "", bank: "", referral_days: "", legal_name: "", legal_address: "", legal_notice: "", policy_fr: "", policy_en: "", google_review: "" };

export const getSettings = cache(async () => {
  const rows = await all("SELECT key, value FROM settings");
  return { ...initial, ...Object.fromEntries(rows.filter((r) => r.key in initial).map((r) => [r.key, r.value])) };
});

// Only the ones given change
export const saveSettings = (values) =>
  tx(async (q) => {
    for (const key of Object.keys(initial).filter((k) => k in values)) {
      await q.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, values[key]);
    }
  });

// WhatsApp needs the country code: 06 12 34 56 78 becomes +212612345678
export const fullNumber = (number) => number.replace(/[^\d+]/g, "").replace(/^00/, "+").replace(/^0(?=[5-7]\d{8}$)/, "+212");

// The same number written in any way, "+212 6...", "00212 6..." or "06...", gives the same digits
export const phoneKey = (number) => number.replace(/\D/g, "").replace(/^00/, "").replace(/^(?:2120?|0)(?=\d{9}$)/, "");

export const whatsappUrl = (number, text = "") => `https://wa.me/${number.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
