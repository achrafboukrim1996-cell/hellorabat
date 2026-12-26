import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import localFont from "next/font/local";

export const sans = Inter({ subsets: ["latin"], axes: ["opsz"], variable: "--font-sans", display: "swap" });
export const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--font-arabic", display: "swap", preload: false });

// The giant "Hello Rabat" behind the tower: the narrow cut of Instrument Sans, reduced to the eight letters of these two words
export const hero = localFont({ src: "./type/hello-rabat.woff2", weight: "500", variable: "--font-hero", display: "swap", adjustFontFallback: false });
