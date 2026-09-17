import type { NextConfig } from "next";

// Hôte Supabase de l'environnement courant : 127.0.0.1:54321 en local,
// https://api.entrepreneurbenin.pro en production (injecté en build-arg par le
// Dockerfile). Ses photos Storage doivent pouvoir passer par l'optimiseur
// next/image, quel que soit l'hébergement choisi.
const currentSupabaseStoragePattern = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    const { protocol, hostname, port } = new URL(raw);
    if (protocol !== "http:" && protocol !== "https:") return null;
    return {
      protocol: protocol.slice(0, -1) as "http" | "https",
      hostname,
      ...(port ? { port } : {}),
      pathname: "/storage/v1/object/public/**",
    };
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    // Sans cela, importer une icone de @phosphor-icons/react (57 Mo de
    // paquet) ou un composant de framer-motion tire une grande partie de
    // la bibliotheque dans le bundle. Next ne garde alors que ce qui est
    // reellement utilise.
    optimizePackageImports: ["@phosphor-icons/react", "framer-motion"],
    // Next 16 fait transiter le corps de toute requête matchée par le proxy
    // (src/proxy.ts, dont /api/upload) par un buffer limité à 10 Mo par
    // défaut — au-delà, le corps est tronqué silencieusement et l'upload
    // échoue ("Aucun fichier reçu.") avant même d'atteindre la route.
    // Alignée sur la limite Nginx (150 Mo, plusieurs photos par requête).
    proxyClientMaxBodySize: "150mb",
  },
  images: {
    // Next 16 refuse d'optimiser une image dont l'hôte résout vers une IP privée
    // ou loopback (protection SSRF) : sans cette exception, chaque photo servie
    // par le Supabase local (127.0.0.1:54321) répondait 400 et s'affichait
    // cassée. Activée en développement seulement ; en production les photos
    // viennent d'un hôte public et la protection reste entière.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
    // AVIF puis WebP : 30 à 50 % plus léger que le JPEG à qualité égale,
    // ce qui compte surtout sur les connexions mobiles.
    formats: ['image/avif', 'image/webp'],
    // Tailles réellement servies : évite de générer des variantes inutiles.
    deviceSizes: [390, 640, 828, 1080, 1200, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    minimumCacheTTL: 2592000,
    // Hôtes autorisés pour next/image. À garder aligné avec canOptimizePhoto()
    // dans src/lib/photos.ts (qui évite l'optimiseur pour tout autre hôte).
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      // Supabase Storage local (photos d'événements en développement),
      // accessible indifféremment via 127.0.0.1 ou localhost.
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "54321",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "54321",
        pathname: "/storage/v1/object/public/**",
      },
      // Supabase auto-hébergé de production (deploy/nginx, supabase/self-host).
      {
        protocol: "https",
        hostname: "api.entrepreneurbenin.pro",
        pathname: "/storage/v1/object/public/**",
      },
      // Supabase hébergé sur supabase.com : <ref>.supabase.co et le nouvel hôte
      // dédié <ref>.storage.supabase.co.
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // Et, quoi qu'il arrive, l'hôte réellement configuré pour ce build.
      ...(currentSupabaseStoragePattern ? [currentSupabaseStoragePattern] : []),
    ],
  },
};

export default nextConfig;
