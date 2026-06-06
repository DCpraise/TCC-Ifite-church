/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow access from local network (phones on same WiFi)
  allowedDevOrigins: ["*"],
  // Fix SWC binary issue on Windows
  experimental: {
    forceSwcTransforms: false,
  },
};

module.exports = nextConfig;
