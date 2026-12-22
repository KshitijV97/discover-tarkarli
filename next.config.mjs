/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // E2E runs build into their own folder so they never clobber `next dev`'s .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The container image needs a self-contained build (Dockerfile). Other hosts use `next start`.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Photo uploads go through a server action. The browser shrinks them to 3.5 MB first (src/lib/shrink-photo.ts).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Room photos may come from any storage host (Supabase Storage, S3, R2…).
  // We render them with plain <img>, so no remotePatterns lock-in is needed.
};

export default nextConfig;
