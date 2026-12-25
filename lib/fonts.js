import { Amiri, Cormorant_Garamond, IBM_Plex_Sans_Arabic, Instrument_Sans } from "next/font/google";

export const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-sans", display: "swap" });
export const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--font-arabic", display: "swap", preload: false });

// Headlines
export const serif = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-serif", display: "swap" });
export const serifArabic = Amiri({ subsets: ["arabic"], weight: "700", variable: "--font-serif-arabic", display: "swap", preload: false });
