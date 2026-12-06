/** @type {import('next').NextConfig} */
const nextConfig = {
  // Server Actions are our write path; keep default body size.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};
export default nextConfig;
