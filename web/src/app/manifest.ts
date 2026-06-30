import type { MetadataRoute } from "next";
import { siteManifest } from "./site-metadata";

export default function manifest(): MetadataRoute.Manifest {
  return siteManifest;
}
