import ar from "./ar";
import en from "./en";
import es from "./es";
import fr from "./fr";
import { langs } from "../routes";

const dictionaries = { fr, en, es, ar };

export const getDict = (lang) => dictionaries[lang] ?? fr;
export const languageList = langs.map((lang) => ({ lang, label: dictionaries[lang].label, short: dictionaries[lang].short }));
