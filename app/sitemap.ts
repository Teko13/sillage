import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/agency";
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl()}/`, priority: 1 }, { url: `${siteUrl()}/informations`, priority: 0.3 }];
}
