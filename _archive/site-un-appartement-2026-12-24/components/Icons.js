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
export const Check = () => (
  <svg {...base}><path d="M4 13l5 5L20 6" /></svg>
);
