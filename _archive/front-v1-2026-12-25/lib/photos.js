import lit from "@/public/images/appartement/lit.webp";
import salon from "@/public/images/appartement/salon.webp";
import sejourBureau from "@/public/images/appartement/sejour-bureau.webp";
import sejourJour from "@/public/images/appartement/sejour-jour.webp";
import serrure from "@/public/images/appartement/serrure.webp";
import gare from "@/public/images/quartier/gare.webp";
import mausolee from "@/public/images/quartier/mausolee.webp";
import medina from "@/public/images/quartier/medina.webp";
import oudayas from "@/public/images/quartier/oudayas.webp";
import tourHassan from "@/public/images/quartier/tour-hassan.webp";

// Pictures of the site itself. The photos of each apartment are managed in the team area.
export const photos = { lit, salon, sejourBureau, sejourJour, serrure, gare, mausolee, medina, oudayas, tourHassan };

const commons = "https://commons.wikimedia.org/wiki/File:";
const bySa = { licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/" };
const cc0 = { licence: "CC0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/" };

export const credits = [
  { photo: "medina", author: "Yamen", url: `${commons}A_street_in_the_old_Medina_of_Rabat_08112020.jpg`, ...bySa },
  { photo: "gare", author: "CAPTAIN RAJU", url: `${commons}Rabat_Ville_railway_station_in_2026.01.jpg`, ...cc0 },
  { photo: "oudayas", author: "Holger Uwe Schmitt", url: `${commons}%22Eine_beeindruckende_Festung%22._11.jpg`, ...bySa },
  { photo: "tourHassan", author: "Holger Uwe Schmitt", url: `${commons}%22Unvollendet_geblieben_sind_Turm_und_Moschee%22._04.jpg`, ...bySa },
  { photo: "mausolee", author: "Holger Uwe Schmitt", url: `${commons}%22Ein_architektonisches_Meisterwerk%22_-_Mausoleum_of_Mohamed_V_11.jpg`, ...bySa },
];

export const heroCredit = { author: "Carlos ZGZ", url: `${commons}Hassan_Tower_and_columns_(Rabat,_Morocco)_(15126547404).jpg`, ...cc0 };
