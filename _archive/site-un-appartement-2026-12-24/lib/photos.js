import bureau from "@/public/images/appartement/bureau.webp";
import coinCafe from "@/public/images/appartement/coin-cafe.webp";
import couloir from "@/public/images/appartement/couloir.webp";
import cuisine from "@/public/images/appartement/cuisine.webp";
import flechettes from "@/public/images/appartement/flechettes.webp";
import lavabo from "@/public/images/appartement/lavabo.webp";
import laveLinge from "@/public/images/appartement/lave-linge.webp";
import lit from "@/public/images/appartement/lit.webp";
import rangement from "@/public/images/appartement/rangement.webp";
import salleDeBain from "@/public/images/appartement/salle-de-bain.webp";
import salon from "@/public/images/appartement/salon.webp";
import sejourBureau from "@/public/images/appartement/sejour-bureau.webp";
import sejourJour from "@/public/images/appartement/sejour-jour.webp";
import sejourSoir from "@/public/images/appartement/sejour-soir.webp";
import serrure from "@/public/images/appartement/serrure.webp";
import television from "@/public/images/appartement/television.webp";
import toilettes from "@/public/images/appartement/toilettes.webp";
import vaisselle from "@/public/images/appartement/vaisselle.webp";
import gare from "@/public/images/quartier/gare.webp";
import immeuble from "@/public/images/quartier/immeuble.webp";
import mausolee from "@/public/images/quartier/mausolee.webp";
import medina from "@/public/images/quartier/medina.webp";
import oudayas from "@/public/images/quartier/oudayas.webp";
import passageCherif from "@/public/images/quartier/passage-cherif.webp";
import tourHassan from "@/public/images/quartier/tour-hassan.webp";

export const photos = {
  bureau, coinCafe, couloir, cuisine, flechettes, lavabo, laveLinge, lit, rangement, salleDeBain, salon, sejourBureau, sejourJour, sejourSoir, serrure, television, toilettes, vaisselle,
  gare, immeuble, mausolee, medina, oudayas, passageCherif, tourHassan,
};

// Order of the full photo tour
export const tour = [
  "sejourJour", "sejourSoir", "salon", "lit", "sejourBureau", "bureau", "television", "cuisine", "coinCafe", "vaisselle", "laveLinge",
  "salleDeBain", "lavabo", "toilettes", "couloir", "rangement", "serrure", "passageCherif", "immeuble",
];

// Minutes on foot from the building
export const walks = [
  { id: "medina", minutes: 5 },
  { id: "gare", minutes: 10 },
  { id: "oudayas", minutes: 21 },
  { id: "tourHassan", minutes: 24 },
  { id: "mausolee", minutes: 25 },
];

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
