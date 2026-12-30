/**
 * Identité de l'agence.
 *
 * Tout champ laissé vide ("") ne s'affiche nulle part sur le site.
 * Les champs marqués « À COMPLÉTER » sont obligatoires avant la mise en ligne
 * d'une agence de voyages en France.
 */
export const agency = {
  name: "SILLAGE",
  baseline: "Des voyages dessinés pour vous, du premier hublot au dernier souvenir.",
  /** Adresse publique du site, sans barre finale. Remplacée par NEXT_PUBLIC_SITE_URL si définie. */
  url: "",

  contact: {
    phone: "", // À COMPLÉTER, ex. "+33 1 00 00 00 00"
    email: "", // À COMPLÉTER
    address: { street: "", postalCode: "", city: "", country: "" }, // À COMPLÉTER
    hours: "", // À COMPLÉTER, ex. "Du lundi au vendredi, de 9 h à 18 h"
  },

  /** Affichés près du formulaire uniquement s'ils sont remplis. N'y mettre que des engagements tenus. */
  commitments: [] as string[], // À COMPLÉTER, ex. "Réponse sous deux jours ouvrés"

  legal: {
    companyName: "", // À COMPLÉTER : raison sociale et forme juridique
    capital: "", // À COMPLÉTER si applicable
    siret: "", // À COMPLÉTER
    vat: "", // À COMPLÉTER si applicable
    travelRegistry: "", // À COMPLÉTER : immatriculation au registre des opérateurs de voyages
    financialGuarantor: "", // À COMPLÉTER : garant financier, nom et adresse
    liabilityInsurance: "", // À COMPLÉTER : assurance responsabilité civile professionnelle
    mediator: "", // À COMPLÉTER : médiateur de la consommation
    publisher: "", // À COMPLÉTER : directeur ou directrice de la publication
    host: "", // À COMPLÉTER : hébergeur du site
    termsOfSale: "", // À COMPLÉTER : conditions de vente (texte)
    legalNotice: "", // À COMPLÉTER : mentions complémentaires (texte)
    /** Décrit le fonctionnement réel du formulaire. À faire valider et compléter (durée, responsable, recours). */
    privacy:
      "Les informations saisies dans le formulaire servent uniquement à préparer votre voyage et à vous répondre. Elles sont transmises par e-mail à l’agence. Aucun cookie publicitaire ni outil de mesure d’audience n’est installé par ce site. Un brouillon du formulaire est conservé dans votre navigateur, le temps de votre visite.",
  },
};

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || agency.url || "http://localhost:3000").replace(/\/$/, "");

/** Liste des informations encore vides, utilisée par la page d'informations en développement. */
export function missingAgencyFields() {
  const l = agency.legal;
  const c = agency.contact;
  const all: [string, string][] = [
    ["Téléphone", c.phone], ["E-mail", c.email], ["Adresse", c.address.street],
    ["Raison sociale", l.companyName], ["SIRET", l.siret],
    ["Immatriculation au registre des opérateurs de voyages", l.travelRegistry],
    ["Garant financier", l.financialGuarantor],
    ["Assurance responsabilité civile professionnelle", l.liabilityInsurance],
    ["Médiateur", l.mediator], ["Directeur de la publication", l.publisher],
    ["Hébergeur", l.host], ["Conditions de vente", l.termsOfSale],
  ];
  return all.filter(([, v]) => !v).map(([k]) => k);
}
