import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: "2026-08-01",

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
      { code: "km", language: "km-KH", file: "km.json" },
      { code: "en", language: "en-US", file: "en.json" },
    ],
    defaultLocale: "km",
    strategy: "no_prefix",
    detectBrowserLanguage: { useCookie: true, fallbackLocale: "km" },
  },

  ui: {
    theme: {
      colors: ["primary", "secondary", "tertiary", "info", "success", "warning", "error"],
    },
  },

  icon: {
    clientBundle: { scan: true },
  },

  fonts: {
    families: [
      { name: "Noto Sans", provider: "google" },
      { name: "Noto Serif", provider: "google" },
      { name: "Noto Sans Khmer", provider: "google" },
      { name: "Noto Serif Khmer", provider: "google" },
    ],
  },

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: ["@vue/devtools-core", "better-auth/client/plugins"],
    },
  },

  hub: {
    blob: true,
    db: {
      dialect: "postgresql",
      driver: process.env.DATABASE_DRIVER as any,
      casing: "snake_case",
    },
  },

  nitro: {
    experimental: {
      tasks: true,
    },
    scheduledTasks: {
      "0 17 * * *": ["recurring:materialize"],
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
    "/sign-in": { auth: "guest" },
    "/sign-up": { auth: "guest" },
    "/forgot-password": { auth: "guest" },
    "/reset-password": { auth: "guest" },
    "/account": { auth: "user" },
    "/rooms/**": { auth: "user" },
    "/rooms": { auth: "user" },
    "/join/**": { auth: "user" },
  },

  runtimeConfig: {
    resend: {
      apiKey: "",
      fromEmail: "",
    },
  },
});
