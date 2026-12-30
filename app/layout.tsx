import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { agency, siteUrl } from "@/config/agency";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap", fallback: ["system-ui", "sans-serif"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Sillage, voyages sur mesure", template: "%s | Sillage" },
  description: agency.baseline,
  applicationName: "Sillage",
  authors: [{ name: "Teko Fabrice", url: "https://teko-fabrice.vercel.app/" }],
  creator: "Teko Fabrice",
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "fr_FR", siteName: "Sillage", title: "Sillage, voyages sur mesure", description: agency.baseline, url: "/" },
  twitter: { card: "summary_large_image", title: "Sillage, voyages sur mesure", description: agency.baseline },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#DDE7E0" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={outfit.variable}>
      <body>{children}</body>
    </html>
  );
}
