const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, "aria-hidden": true };

export const Menu = () => (
  <svg {...base}><path d="M2 5h20M2 12h20M2 19h20" /></svg>
);
export const Close = () => (
  <svg {...base}><path d="M5 5l14 14M19 5L5 19" /></svg>
);
export const Arrow = () => (
  <svg {...base} className="flip"><path d="M3 12h18M13 4l8 8-8 8" /></svg>
);
export const ArrowBack = () => (
  <svg {...base} className="flip"><path d="M21 12H3M11 4l-8 8 8 8" /></svg>
);
export const ChevronNext = () => (
  <svg {...base} className="flip"><path d="M9 5l7 7-7 7" /></svg>
);
export const ChevronPrev = () => (
  <svg {...base} className="flip"><path d="M15 5l-7 7 7 7" /></svg>
);
export const Plus = () => (
  <svg {...base}><path d="M12 4v16M4 12h16" /></svg>
);
export const Minus = () => (
  <svg {...base}><path d="M4 12h16" /></svg>
);
export const WhatsApp = () => (
  <svg {...base} width="28" height="28"><path d="M3.5 20.5l1.3-4.4a8.6 8.6 0 1 1 3.3 3.2z" /><path d="M8.6 8.3c.2-.6.9-.8 1.3-.4l.9 1.3-.7 1.2a6 6 0 0 0 3.5 3.5l1.2-.7 1.3.9c.4.4.2 1.1-.4 1.3-3 1.1-8.200-4.100-7.100-7.100z" /></svg>
);
export const Eye = () => (
  <svg {...base}><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></svg>
);
export const EyeOff = () => (
  <svg {...base}><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /><path d="M4 20L20 4" /></svg>
);
export const Check = () => (
  <svg {...base}><path d="M4 13l5 5L20 6" /></svg>
);
