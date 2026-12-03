import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["puppeteer-core", "exceljs", "bcryptjs"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

