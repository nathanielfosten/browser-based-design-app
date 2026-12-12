import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      "jsdom/lib/jsdom/living/generated/utils": false,
      jsdom: false,
      canvas: false,
    };
    config.resolve.fallback = {
      ...(config.resolve.fallback ?? {}),
      fs: false,
      path: false,
      canvas: false,
      jsdom: false,
    };
    return config;
  },
};

export default nextConfig;
