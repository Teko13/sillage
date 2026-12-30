"use client";

import { useEffect, useState } from "react";
import { agency } from "@/config/agency";
import { live, onFrame } from "@/store/live";
import { useDestinations } from "@/store/useDestinations";
import { useFlight } from "@/store/useFlight";
import { useTrip } from "@/store/useTrip";

const LINKS = [["notre-facon", "Notre façon"], ["destinations", "Destinations"], ["mon-voyage", "Mon voyage"]] as const;

export function Nav() {
  const tone = useFlight((s) => s.tone);
  const count = useTrip((s) => s.trip.stops.length);
  const open = useDestinations((s) => s.open);
  const [place, setPlace] = useState("");
  const [hideBar, setHideBar] = useState(true);
  const [solid, setSolid] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let t = "";
    let p = "";
    let b = true;
    let f = false;
    let g = false;
    return onFrame((s, L, y) => {
      // la teinte suit ce qui passe derrière la navigation
      const hero = y < L.vh * 0.25;
      const next = useFlight.getState().gl === "none" && y > L.trip + L.vh * 0.3 && y < L.footer - L.vh * 0.1 ? "dark" : hero ? (live.shade.v > 0.45 ? "dark" : "light") : s.time > 0.32 && y > L.takeoff ? "light" : "dark";
      if (next !== t) useFlight.getState().set({ tone: (t = next) as "dark" | "light" });
      // au-dessus du formulaire, la barre prend un fond plein : elle reste lisible
      let so = false;
      if (!L.mobile && y > L.trip + L.vh * 0.5 && y < L.footer) {
        const top = document.getElementById("voyage-titre")!.getBoundingClientRect().top;
        so = top < 74 && document.getElementById("billet")!.getBoundingClientRect().bottom > 0;
      }
      if (so !== f) setSolid((f = so));
      // sur mobile, la marque s'efface pendant la lecture : rien ne passe sous elle
      const go = L.mobile && y > L.vh * 0.3 && y < L.footer - L.vh * 0.1;
      if (go !== g) setGone((g = go));
      const mid = y + L.vh * 0.45;
      const pl = mid > L.footer ? "" : mid > L.trip + L.vh * 0.4 ? "mon-voyage" : mid > L.takeoff ? "" : mid > L.dest ? "destinations" : mid > L.facon ? "notre-facon" : "";
      if (pl !== p) setPlace((p = pl));
      const hb = y < L.vh * 0.02 ? false : y > L.trip + L.vh * 0.35;
      if (hb !== b) setHideBar((b = hb));
    });
  }, []);

  const phone = agency.contact.phone;
  return (
    <>
      <header className="nav" data-tone={tone} data-fond={solid} data-efface={gone} inert={open !== null} style={open ? { opacity: 0 } : undefined}>
        <a href="#" className="marque" aria-label="Sillage, retour au début">SILLAGE</a>
        <nav className="masque-mobile" aria-label="Navigation principale">
          <ul className="flex list-none" style={{ gap: "clamp(18px, 2.4vw, 38px)" }}>
            {LINKS.map(([id, label]) => (
              <li key={id}>
                <a className="lien" href={`#${id}`} aria-current={place === id ? "true" : undefined}>{label}</a>
              </li>
            ))}
          </ul>
        </nav>
        {phone && <a className="lien num masque-mobile" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>}
        <a className="btn btn-corail masque-mobile" href="#mon-voyage">Composer mon voyage</a>
      </header>
      <div className="barre" data-cachee={hideBar || open !== null}>
        <a className="btn btn-corail" href="#mon-voyage">
          Composer mon voyage{count > 0 && <span className="num"> · {count} {count > 1 ? "étapes" : "étape"}</span>}
        </a>
      </div>
    </>
  );
}
