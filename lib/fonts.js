import { IBM_Plex_Sans_Arabic } from "next/font/google";
import localFont from "next/font/local";

// Inter as Google Fonts serves it, reduced to the weights in use (400 to 700). The first file holds French, English and
// Spanish; the second, the letters of other languages, is downloaded only by a page that shows one.
const latin = localFont({
  src: "./type/inter-latin.woff2",
  weight: "400 700",
  variable: "--font-latin",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0-FF, U+131, U+152-153, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+304, U+308, U+329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const others = localFont({
  src: "./type/inter-latin-ext.woff2",
  weight: "400 700",
  variable: "--font-latin-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-2BA, U+2BD-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-2FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--font-arabic", display: "swap", preload: false });

// Class names for <html>
export const sans = `${latin.variable} ${others.variable}`;
export const arabic = plex.variable;
