import type { NextConfig } from "next";
import { SITE_ORIGIN } from "./src/lib/site";

const nextConfig: NextConfig = {
  // The PDF renderer reads its embedded fonts from disk at runtime
  // and the logo (src/lib/documents/render.tsx); make sure they ship with the functions
  // that generate PDFs (the documents page's server actions).
  outputFileTracingIncludes: {
    "/clients/**": ["./assets/**"],
  },
  // Evidence files are uploaded through server actions: 4 MB per file
  // (src/lib/services/evidence.ts) plus room for the multipart overhead, under
  // Vercel's 4.5 MB request limit.
  experimental: {
    serverActions: { bodySizeLimit: "4.4mb" },
  },
  // The landing page at "/" comes from the SenecAI website (src/lib/site.ts); its images,
  // video and fonts are under /assets there.
  async rewrites() {
    return [
      { source: "/assets/:path*", destination: `${SITE_ORIGIN}/assets/:path*` },
      { source: "/apple-touch-icon.png", destination: `${SITE_ORIGIN}/apple-touch-icon.png` },
    ];
  },
  // Old prototype URLs that people may have bookmarked.
  async redirects() {
    return [
      { source: "/overview", destination: "/home", permanent: false },
      { source: "/inventory", destination: "/home", permanent: false },
      { source: "/compliance-plan/:path*", destination: "/home", permanent: false },
    ];
  },
};

export default nextConfig;
