import type { Metadata } from "next";
import Link from "next/link";
import { agency, missingAgencyFields } from "@/config/agency";

export const metadata: Metadata = { title: "Informations légales et confidentialité", description: "Informations légales et confidentialité de Sillage.", alternates: { canonical: "/informations" } };

export default function Informations() {
  const l = agency.legal;
  const { phone, email, address, hours } = agency.contact;
  const place = [address.street, [address.postalCode, address.city].filter(Boolean).join(" "), address.country].filter(Boolean).join(", ");
  const rows = ([
    ["Raison sociale", l.companyName], ["Capital", l.capital], ["SIRET", l.siret], ["TVA intracommunautaire", l.vat], ["Adresse", place], ["Téléphone", phone], ["E-mail", email], ["Horaires", hours],
    ["Registre des opérateurs de voyages", l.travelRegistry], ["Garant financier", l.financialGuarantor], ["Assurance responsabilité civile professionnelle", l.liabilityInsurance], ["Médiateur de la consommation", l.mediator],
    ["Direction de la publication", l.publisher], ["Hébergement", l.host],
  ] as [string, string][]).filter(([, v]) => v);
  const missing = missingAgencyFields();
  return (
    <main className="infos">
      <Link href="/" className="marque">SILLAGE</Link>
      <h1 className="titre">Informations</h1>
      {rows.length > 0 && <section><h2 className="sous-titre">L’agence</h2><dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
      {l.legalNotice && <section><h2 className="sous-titre">Mentions complémentaires</h2><p>{l.legalNotice}</p></section>}
      {l.termsOfSale && <section><h2 className="sous-titre">Conditions de vente</h2><p>{l.termsOfSale}</p></section>}
      <section id="confidentialite"><h2 className="sous-titre">Confidentialité</h2><p>{l.privacy}</p></section>
      <section><h2 className="sous-titre">Formalités et santé</h2><p>Les conditions d’entrée et les recommandations de santé changent souvent. Votre conseiller vous oriente vers les sources officielles avant toute réservation.</p></section>
      {process.env.NODE_ENV !== "production" && missing.length > 0 && (
        <section className="infos-dev"><h2 className="sous-titre">À compléter avant la mise en ligne</h2><p>Visible uniquement en développement. À renseigner dans config/agency.ts :</p><ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul></section>
      )}
      <p><Link href="/" className="lien">Revenir au voyage</Link></p>
    </main>
  );
}
