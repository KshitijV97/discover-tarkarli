/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // E2E runs build into their own folder so they never clobber `next dev`'s .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Room photos may come from any storage host (Supabase Storage, S3, R2…).
  // We render them with plain <img>, so no remotePatterns lock-in is needed.
};

export default nextConfig;
