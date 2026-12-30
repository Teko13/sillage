import { agency } from "@/config/agency";
import { Signature } from "@/components/signature/Signature";

/** 8. La nuit : coordonnées en haut, signature tout en bas. */
export function Footer() {
  const { phone, email, address, hours } = agency.contact;
  const place = [address.street, [address.postalCode, address.city].filter(Boolean).join(" "), address.country].filter(Boolean);
  const has = phone || email || place.length > 0 || hours;
  return (
    <footer id="contact" className="air pied">
      <div className="pied-haut">
        <p className="sous-titre">SILLAGE</p>
        {has && (
          <address className="num">
            {phone && <a className="lien" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>}
            {email && <a className="lien" href={`mailto:${email}`}>{email}</a>}
            {place.map((l) => <span key={l}>{l}</span>)}
            {hours && <span>{hours}</span>}
          </address>
        )}
        <nav aria-label="Pied de page">
          <a className="lien" href="#notre-facon">Notre façon</a>
          <a className="lien" href="#destinations">Destinations</a>
          <a className="lien" href="#mon-voyage">Mon voyage</a>
          <a className="lien" href="/informations">Informations légales et confidentialité</a>
        </nav>
      </div>
      <Signature />
    </footer>
  );
}
