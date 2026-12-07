import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The sync command produces a fully static site that the user hosts
  // anywhere (any static file server, S3, Netlify drop, etc.).
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
