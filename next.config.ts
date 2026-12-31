import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async redirects() {
    return [
      { source: "/demo/local-play", destination: "/demos", permanent: true },
      { source: "/demo/learning-games", destination: "/demos", permanent: true },
    ];
  },
};

export default nextConfig;
