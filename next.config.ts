import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite は WASM を含むためサーバー側でバンドルせず外部化する。
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
