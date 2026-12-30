import { Experience } from "@/components/Experience";
import { Wall } from "@/components/destinations/Wall";
import { Footer } from "@/components/footer/Footer";
import { Facon, Landing, Takeoff } from "@/components/ground/Ground";
import { Guide } from "@/components/ground/Guide";
import { Crossing } from "@/components/sections/Crossing";
import { Hero } from "@/components/sections/Hero";
import { TripSection } from "@/components/trip/TripForm";
import { Nav } from "@/components/ui/Nav";
import { ShapeDefs } from "@/components/ui/WindowFrame";
import { travelAgencyJsonLd } from "@/lib/jsonld";

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: travelAgencyJsonLd() }} />
      <a className="evitement" href="#destinations">Aller aux destinations</a>
      <div className="jauge" aria-hidden="true" />
      <ShapeDefs />
      <Nav />
      <Experience />
      <main>
        <Guide />
        <Hero />
        <Crossing />
        <Landing />
        <Facon />
        <Wall />
        <Takeoff />
        <TripSection />
      </main>
      <Footer />
    </>
  );
}
