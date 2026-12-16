import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // /api/pet-look reads pictures from public/ by a computed path, so the tracer would copy all of
  // public/ (over 1 GB with the art masters) into that function. Keep only the WebP layers it
  // composes, which keeps the serverless bundle far under Vercel's 250 MB limit.
  outputFileTracingExcludes: {
    "/api/pet-look": [
      "./public/**/*.{png,jpg,jpeg,mov,mp3,svg,ttf,otf,woff,woff2,pdf,md}",
      "./public/{fonts,images}/**/*",
      "./public/assets/*.webp",
      "./public/assets/{audio,avatars,customers,food,home,login,restaurants}/**/*",
      "./public/assets/virtual-pet/*.webp",
      "./public/assets/virtual-pet/{care,catalog-cards-v2,fitted-glasses-cards,fitted-top-cards,item-icons,qa,shared-hats}/**/*",
      "./public/assets/virtual-pet/{moonwhisker-cat,peach-star-pig,skyflare-dragon}/**/*",
    ],
  },
  // Files in public/ are served with `max-age=0` by default, so every visit re-checks every picture.
  // Game art changes rarely: let browsers keep it for a day, and keep using it for a week while a
  // fresh copy is fetched in the background. (Names aren't content-hashed, so not `immutable`.)
  async headers() {
    return [
      {
        source: "/assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
