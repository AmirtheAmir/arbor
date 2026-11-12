import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  serverExternalPackages: ["ts-morph"],
  outputFileTracingIncludes: {
    "/api/analyze-modules": [
      "./src/server/analysis/**/*",
      "./src/components/organisms/RepositoryGraph/analysis/*.ts",
      "./src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts",
      "./src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
