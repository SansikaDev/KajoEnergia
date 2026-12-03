import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Include hackathon CSV/EML packs in serverless traces (Vercel)
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/**/*"],
    "/*": ["./data/**/*"],
  },
  serverExternalPackages: ["postal-mime"],
};

export default nextConfig;
