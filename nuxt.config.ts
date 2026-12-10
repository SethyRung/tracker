import tailwindcss from "@tailwindcss/vite";

function resolveBlobConfig() {
  const blobDriver = (["cloudflare-r2"] as const).find(
    (driver) => driver === process.env.BLOB_DRIVER,
  );

  switch (blobDriver) {
    case "cloudflare-r2":
      return {
        driver: "cloudflare-r2" as const,
        bucketName: process.env.BLOB_BUCKET_NAME || "",
        binding: process.env.BLOB_BINDING || "",
      };
    default:
      return true;
  }
}

const noindex = { "X-Robots-Tag": "noindex" };

const appleStartupSizes = [
  [375, 667, 2],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 896, 2],
  [414, 896, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
  [744, 1133, 2],
  [768, 1024, 2],
  [810, 1080, 2],
  [820, 1180, 2],
  [834, 1194, 2],
  [834, 1210, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
] as const;

export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: "2026-08-01",

  app: {
    head: {
      viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
      meta: [
        { name: "color-scheme", content: "light dark" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { name: "apple-mobile-web-app-title", content: "Tracker" },
      ],
      link: [
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "icon", type: "image/svg+xml", href: "/logo.svg" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
        ...appleStartupSizes.flatMap(([width, height, ratio]) =>
          ["light", "dark"].map((mode) => ({
            rel: "apple-touch-startup-image" as const,
            href: `/splash/${width * ratio}x${height * ratio}-${mode}.png`,
            media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${mode})`,
          })),
        ),
      ],
    },
  },

  css: ["~/assets/css/main.css"],

  modules: [
    "@nuxt/ui",
    "@vueuse/nuxt",
    "@nuxthub/core",
    "@nuxtjs/better-auth",
    "@nuxt/test-utils/module",
    "@nuxtjs/i18n",
  ],

  i18n: {
    locales: [
      { code: "en", language: "en-US", file: "en.json" },
      { code: "km", language: "km-KH", file: "km.json" },
    ],
    strategy: "no_prefix",
  },

  icon: {
    clientBundle: {
      scan: {
        globInclude: [
          "**/*.{vue,jsx,tsx,md,mdc,mdx,yml,yaml}",
          "app/composables/useRoomDashboard.ts",
        ],
      },
    },
  },

  fonts: {
    families: [
      { name: "Inter", provider: "google" },
      { name: "Source Serif 4", provider: "google" },
      { name: "Noto Sans Khmer", provider: "google", global: true, subsets: ["khmer", "latin"] },
      { name: "Noto Serif Khmer", provider: "google", global: true, subsets: ["khmer", "latin"] },
    ],
  },

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: ["@vue/devtools-core", "better-auth/client/plugins"],
    },
  },

  hub: {
    blob: resolveBlobConfig(),
    db: {
      dialect: "postgresql",
      driver: (["postgres-js", "node-postgres", "pglite", "neon-http"] as const).find(
        (driver) => driver === process.env.DATABASE_DRIVER,
      ),
      casing: "snake_case",
    },
  },

  nitro: {
    alias: {
      "@react-email/render": "unenv/mock/empty",
    },
    experimental: {
      tasks: true,
    },
    scheduledTasks: {
      "0 0 1 * *": ["recurring:materialize"],
      "0 18 * * *": ["rooms:purge"],
    },
  },

  auth: {
    schema: {
      casing: "snake_case",
    },
    redirects: {
      login: "/sign-in",
      guest: "/",
      authenticated: "/",
      logout: "/",
    },
  },

  routeRules: {
    "/sign-in": { auth: "guest", headers: noindex },
    "/sign-up": { auth: "guest", headers: noindex },
    "/forgot-password": { auth: "guest", headers: noindex },
    "/reset-password": { auth: "guest", headers: noindex },
    "/rooms/**": { auth: "user", headers: noindex },
    "/rooms": { auth: "user", headers: noindex },
    "/join/**": { auth: "user", headers: noindex },
  },

  runtimeConfig: {
    resend: {
      apiKey: "",
      fromEmail: "",
    },
    onesignal: {
      restApiKey: "",
    },
    public: {
      onesignal: {
        appId: "",
      },
    },
  },
});
