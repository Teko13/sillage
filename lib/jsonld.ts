import { agency, siteUrl } from "@/config/agency";

/** Données structurées : uniquement ce qui est renseigné dans la configuration. */
export function travelAgencyJsonLd() {
  const { phone, email, address: a } = agency.contact;
  const data: Record<string, unknown> = {
    "@context": "https://schema.org", "@type": "TravelAgency", name: "Sillage", description: agency.baseline, url: siteUrl(), image: `${siteUrl()}/opengraph-image.jpg`,
  };
  if (agency.legal.companyName) data.legalName = agency.legal.companyName;
  if (phone) data.telephone = phone;
  if (email) data.email = email;
  if (a.street || a.city) data.address = { "@type": "PostalAddress", ...(a.street && { streetAddress: a.street }), ...(a.postalCode && { postalCode: a.postalCode }), ...(a.city && { addressLocality: a.city }), ...(a.country && { addressCountry: a.country }) };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
