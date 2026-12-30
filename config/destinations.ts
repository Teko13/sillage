/**
 * Les six destinations.
 *
 * EXEMPLE À VALIDER : les saisons, durées et prix ci-dessous sont des exemples
 * de mise en page. Chaque valeur doit être vérifiée par l'agence avant la mise
 * en ligne. Un prix à `null` affiche « Sur devis ».
 *
 * `photo` est facultatif : chemin d'une vraie photo dans /public, affichée dans
 * le panneau de la destination si elle est renseignée.
 */
export type DestinationId = "namibie" | "lofoten" | "acores" | "patagonie" | "kyoto" | "oman";

export type Destination = {
  id: DestinationId;
  name: string;
  promise: string;
  season: string; // exemple à valider
  duration: string; // exemple à valider
  priceFrom: number | null; // euros par personne, exemple à valider
  highlights: [string, string, string];
  /** Heure de départ de la lumière : 0 aube, 0.5 jour, 1 soir. */
  light: number;
  alt: string;
  photo?: { src: string; alt: string };
};

export const destinations: Destination[] = [
  {
    id: "namibie",
    name: "Namibie",
    promise: "Le silence, à perte de vue.",
    season: "Mai à octobre", // exemple à valider
    duration: "12 à 15 jours", // exemple à valider
    priceFrom: 4200, // exemple à valider
    highlights: ["Marcher sur la crête d’une dune au lever du jour", "Traverser une cuvette de sel blanche", "Dormir loin de toute lumière"],
    light: 0.1,
    alt: "Dunes rouges aux crêtes nettes autour d’une cuvette de sel blanche, vues du ciel",
  },
  {
    id: "lofoten",
    name: "Lofoten",
    promise: "La nuit y danse.",
    season: "Septembre à mars", // exemple à valider
    duration: "7 à 10 jours", // exemple à valider
    priceFrom: 2900, // exemple à valider
    highlights: ["Guetter une aurore depuis le rivage", "Longer les fjords par la route côtière", "Partager la table d’un village de pêcheurs"],
    light: 1,
    alt: "Pics noirs enneigés au bord d’un fjord, villages éclairés et aurore verte, vus du ciel",
  },
  {
    id: "acores",
    name: "Açores",
    promise: "Des volcans devenus jardins.",
    season: "Avril à octobre", // exemple à valider
    duration: "8 à 12 jours", // exemple à valider
    priceFrom: 1900, // exemple à valider
    highlights: ["Faire le tour d’un cratère à pied", "Se baigner dans une source chaude", "Changer d’île selon la météo"],
    light: 0.34,
    alt: "Cratère vert abritant deux lacs, l’un bleu, l’autre vert, au bord de l’océan, vu du ciel",
  },
  {
    id: "patagonie",
    name: "Patagonie",
    promise: "Au bout, tout commence.",
    season: "Novembre à mars", // exemple à valider
    duration: "14 à 18 jours", // exemple à valider
    priceFrom: null,
    highlights: ["Voir le granit rosir au lever du soleil", "Approcher un glacier en bateau", "Marcher plusieurs jours, refuge après refuge"],
    light: 0.06,
    alt: "Aiguilles de granit roses au-dessus d’un glacier et d’un lac laiteux, vues du ciel",
  },
  {
    id: "kyoto",
    name: "Kyoto",
    promise: "Le temps y marche doucement.",
    season: "Mars à mai, octobre à novembre", // exemple à valider
    duration: "10 à 14 jours", // exemple à valider
    priceFrom: 3600, // exemple à valider
    highlights: ["Entrer dans un temple avant l’ouverture au public", "Suivre un sentier entre les érables", "Prendre le thé dans une maison de bois"],
    light: 0.76,
    alt: "Collines boisées dans la brume, toits sombres, pagode et érables rouges, vus du ciel",
  },
  {
    id: "oman",
    name: "Oman",
    promise: "Le désert a une rive.",
    season: "Octobre à avril", // exemple à valider
    duration: "9 à 12 jours", // exemple à valider
    priceFrom: 2700, // exemple à valider
    highlights: ["Nager dans un oued turquoise", "Traverser les montagnes plissées du Hajar", "Finir la route face à la mer"],
    light: 0.5,
    alt: "Montagnes aux strates plissées, oued turquoise et mer, vus du ciel en plein midi",
  },
];

export const destinationById = (id: string) => destinations.find((d) => d.id === id);
export const isDestinationId = (id: unknown): id is DestinationId =>
  typeof id === "string" && destinations.some((d) => d.id === id);
