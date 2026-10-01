import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: ['@napi-rs/canvas'],
};

export default nextConfig;
