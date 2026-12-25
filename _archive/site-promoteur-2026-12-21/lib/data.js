// NOTE: placeholder content — replace with real HelloRabat projects, prices and contact details.
export const SITE = {
  name: "HelloRabat",
  phone: "0537 00 00 00",
  phoneHref: "tel:0537000000",
  email: "contact@hellorabat.ma",
  address: ["Avenue Mohammed V, Agdal", "10090 – Rabat"],
  hours: "Service et appels gratuits du lundi au samedi de 9h à 20h et le dimanche de 10h à 18h.",
  social: {
    linkedin: "https://www.linkedin.com/",
    instagram: "https://www.instagram.com/",
    facebook: "https://www.facebook.com/",
  },
};

export const TYPES = ["Appartement", "Lots", "Villa"];

// band colors used on project cards — derived from the HelloRabat logo (green + gold)
export const BANDS = {
  green: { bg: "#2f7d5b", fg: "#fff" },
  yellow: { bg: "#c0882a", fg: "#fff" },
  blue: { bg: "#0b3d2c", fg: "#fff" },
  red: { bg: "#a8462f", fg: "#fff" },
};

export const projects = [
  {
    slug: "residence-des-orangers",
    name: "Résidence des Orangers",
    type: "Villa",
    city: "Souissi",
    price: "2.9",
    priceUnit: "Mdh",
    surface: "de 151m² à 383m²",
    image: "/images/villa-souissi.jpg",
    gallery: ["/images/villa-souissi.jpg", "/images/interieur-salon.jpg", "/images/villa-piscine.jpg"],
    band: "yellow",
    desc: "Villas contemporaines dans le quartier résidentiel de Souissi, entourées de jardins privatifs et à quelques minutes du centre de Rabat.",
    features: ["Jardin privatif", "Piscine optionnelle", "Domotique", "Sécurité 24h/24", "Garage double"],
  },
  {
    slug: "domaine-bouregreg",
    name: "Domaine Bouregreg",
    type: "Appartement",
    city: "Hay Riad",
    price: null,
    surface: "de 85m² à 116m²",
    image: "/images/appart-hayriad.jpg",
    gallery: ["/images/appart-hayriad.jpg", "/images/interieur-sejour.jpg", "/images/interieur-salon.jpg"],
    band: "green",
    desc: "Appartements lumineux à Hay Riad, avec terrasses, espaces verts communs et accès rapide au tramway.",
    features: ["Terrasse", "Parking en sous-sol", "Espaces verts", "Salle de sport", "Conciergerie"],
  },
  {
    slug: "jardins-de-temara",
    name: "Jardins de Témara",
    type: "Villa",
    city: "Témara",
    price: "4.9",
    priceUnit: "Mdh",
    surface: "de 276m² à 357m²",
    image: "/images/villa-temara.jpg",
    gallery: ["/images/villa-temara.jpg", "/images/villa-moderne.jpg", "/images/interieur-salon.jpg"],
    band: "blue",
    desc: "Un domaine de villas familiales avec piscine, au calme, proche des plages et des écoles.",
    features: ["Piscine", "Jardin", "Quartier calme", "Proche plages", "Écoles à proximité"],
  },
  {
    slug: "chemin-des-oliviers",
    name: "Chemin des Oliviers",
    type: "Lots",
    city: "Harhoura",
    price: "5 200",
    priceUnit: "DH/m²",
    surface: "De 200m² à 440m²",
    image: "/images/lots-harhoura.jpg",
    gallery: ["/images/lots-harhoura.jpg", "/images/villa-piscine.jpg"],
    band: "red",
    desc: "Lots de terrain viabilisés à Harhoura, idéals pour construire la villa de vos rêves à deux pas de l'océan.",
    features: ["Lots viabilisés", "Titre foncier individuel", "Vue dégagée", "Proche océan"],
  },
  {
    slug: "carre-agdal",
    name: "Carré Agdal",
    type: "Appartement",
    city: "Agdal",
    price: null,
    surface: "De 56m² à 73m²",
    image: "/images/appart-agdal.jpg",
    gallery: ["/images/appart-agdal.jpg", "/images/interieur-sejour.jpg"],
    band: "blue",
    desc: "Studios et appartements au cœur d'Agdal, parfaits pour l'investissement locatif comme pour la résidence principale.",
    features: ["Cœur d'Agdal", "Ascenseur", "Parking", "Investissement locatif"],
  },
  {
    slug: "allee-des-pins",
    name: "Allée des Pins",
    type: "Lots",
    city: "Bouknadel",
    price: null,
    surface: "De 200m² à 474m²",
    image: "/images/lots-bouknadel.jpg",
    gallery: ["/images/lots-bouknadel.jpg"],
    band: "green",
    desc: "Terrains en lisière de forêt à Bouknadel, pour bâtir à votre image dans un cadre naturel.",
    features: ["Lisière de forêt", "Viabilisation complète", "Accès autoroute"],
  },
  {
    slug: "villas-oudayas",
    name: "Villas Oudayas",
    type: "Villa",
    city: "Rabat",
    price: null,
    surface: "de 240m² à 420m²",
    image: "/images/villa-facade.jpg",
    gallery: ["/images/villa-facade.jpg", "/images/villa-nuit.jpg"],
    band: "red",
    desc: "Une adresse confidentielle de villas d'architecte, pensée pour les familles exigeantes.",
    features: ["Architecture contemporaine", "Jardin paysager", "Sécurité 24h/24"],
  },
];

// order of the hero slider (like the reference: 5 featured projects)
export const heroSlugs = ["residence-des-orangers", "jardins-de-temara", "chemin-des-oliviers", "villas-oudayas", "domaine-bouregreg"];

// "Sold out" programmes shown in the footer
export const soldOut = {
  Villa: ["Les Jardins d'Agdal", "Riad Souissi", "Villas Al Andalous"],
  Appartement: ["Résidence Hassan"],
  Lots: ["Lots Ain Atiq", "Chemin des Palmiers"],
};

export const testimonials = [
  { name: "Farah T.", date: "20 septembre 2025", text: "La valeur du quartier ne cessera d'augmenter. C'est pour nous un investissement sûr et serein." },
  { name: "Amine H.", date: "20 septembre 2025", text: "L'emplacement est exceptionnel. Être à quelques minutes de la Corniche tout en restant dans un environnement résidentiel, c'est idéal." },
  { name: "Salma K.", date: "20 septembre 2025", text: "Nous allons enfin pouvoir construire la villa de nos rêves, avec tous les détails que nous avons imaginés depuis des années." },
  { name: "Rachid & Hajar", date: "20 septembre 2025", text: "Trouver un terrain aussi bien situé à Rabat est rare. Une très belle opportunité." },
  { name: "Rania K.", date: "20 septembre 2025", text: "Bien plus qu'un projet immobilier : un engagement pour un cadre de vie plus sain." },
  { name: "Nadia S.", date: "20 septembre 2025", text: "L'harmonie entre nature, loisirs et habitat. Un coup de cœur immédiat." },
];

export const faqs = [
  { q: "Quels sont les standards de construction et de qualité de vos projets ?", a: "Chaque programme est réalisé avec des matériaux sélectionnés, des finitions soignées et un suivi de chantier rigoureux, dans le respect des normes en vigueur." },
  { q: "Où se situent vos programmes immobiliers actuels ?", a: "Principalement à Rabat et dans sa périphérie : Agdal, Souissi, Hay Riad, Témara, Harhoura et Bouknadel." },
  { q: "Proposez-vous des biens pour l'investissement locatif ou uniquement pour la résidence principale ?", a: "Les deux. Nos villas, appartements et lots de terrain conviennent aussi bien à une résidence principale qu'à un investissement locatif." },
  { q: "Comment puis-je visiter un bien ou obtenir plus de détails sur un projet ?", a: "Par téléphone, via le formulaire de contact en ligne, ou en prenant rendez-vous dans notre showroom à Rabat." },
  { q: "Qu'est-ce qui distingue HelloRabat des autres promoteurs ?", a: "Notre connaissance fine de la ville, le respect des délais, et une garantie de transparence sur les prix et la qualité." },
  { q: "Quel est l'engagement concret de HelloRabat envers ses clients ?", a: "Un interlocuteur unique, un parcours clair et sans surprise, et le respect de la parole donnée, de la signature à la remise des clés." },
];
