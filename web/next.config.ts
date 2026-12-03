import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Allow reading hackathon reference data from the repo root (sibling of /web)
  outputFileTracingRoot: path.join(__dirname, ".."),
  serverExternalPackages: ["postal-mime"],
};

export default nextConfig;
