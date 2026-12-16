/** @type {import('next').NextConfig} */
const nextConfig = {
  // tests use their own build folder, so they never break a running demo server
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Server Actions are our write path; keep default body size.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};
export default nextConfig;
