import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
  // The local word bank is read at runtime when Supabase is not configured.
  // Make sure it is traced into the serverless output.
  outputFileTracingIncludes: {
    "/**/*": ["./data/words.csv"],
  },
};

export default nextConfig;
