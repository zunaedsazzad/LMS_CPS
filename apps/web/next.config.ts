import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Each app installs its own dependencies (Strapi does not tolerate npm
  // workspace hoisting), so pin the root here or Next.js picks the repo root.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // `pg` is a native/CJS module — keep it out of the bundler and require it at
  // runtime on the server.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
