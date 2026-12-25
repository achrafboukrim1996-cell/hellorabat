const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" };

export const Phone = ({ s = 16 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" {...base}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>
);
export const Menu = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const Close = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const ArrowRight = ({ s = 18 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" {...base} strokeWidth={2}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ArrowDown = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={2}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
);
export const ChevL = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2}><path d="M15 6l-6 6 6 6" /></svg>
);
export const ChevR = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2}><path d="M9 6l6 6-6 6" /></svg>
);
export const User = ({ s = 16 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" {...base}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
);
export const Calendar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2" /></svg>
);
export const Headset = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" {...base}><path d="M3 14v-2a9 9 0 0 1 18 0v2" /><rect x="2" y="14" width="5" height="6" rx="2" /><rect x="17" y="14" width="5" height="6" rx="2" /></svg>
);
export const Pencil = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base}><path d="M17 3l4 4L8 20H4v-4z" /></svg>
);
export const LinkedIn = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.2 0-2.9-1.8-2.9s-2 1.4-2 2.8V21h-4z" /></svg>
);
export const Instagram = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" /></svg>
);
export const Facebook = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v7h4v-7h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8z" /></svg>
);
// the slanted "door" mark used on cards & section titles
export const Mark = ({ color = "currentColor" }) => (
  <svg className="mark" viewBox="0 0 34 40"><path d="M2 8 L32 2 V38 H2 Z" fill="none" stroke={color} strokeWidth="3.5" /><path d="M12 14 L24 12 V38 H12 Z" fill={color} /></svg>
);
