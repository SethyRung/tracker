<script setup lang="ts">
const title = "Household Bill Splitter for USD and KHR | Tracker";
const description =
  "Split rent, groceries, and recurring bills with roommates. Track who paid, use equal or custom splits, and settle USD and KHR balances separately.";
const siteUrl = useRuntimeConfig().public.siteUrl;
const canonical = siteUrl && URL.canParse("/", siteUrl) ? new URL("/", siteUrl).href : undefined;
const image = canonical ? new URL("/social-card.png", canonical).href : undefined;
const imageAlt = "Tracker — Split household bills in USD and KHR";

useSeoMeta({
  title,
  description,
  ogTitle: title,
  ogDescription: description,
  ogSiteName: "Tracker",
  ogType: "website",
  ogLocale: "en_US",
  ogUrl: canonical,
  ogImage: image,
  ogImageAlt: image ? imageAlt : undefined,
  ogImageWidth: image ? 1200 : undefined,
  ogImageHeight: image ? 630 : undefined,
  twitterCard: image ? "summary_large_image" : undefined,
  twitterTitle: title,
  twitterDescription: description,
  twitterImage: image,
  twitterImageAlt: image ? imageAlt : undefined,
});

useHead({
  htmlAttrs: { lang: "en" },
  link: canonical ? [{ rel: "canonical", href: canonical }] : [],
  script: canonical
    ? [
        {
          type: "application/ld+json",
          innerHTML: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Tracker",
            url: canonical,
            inLanguage: "en",
            description,
          }),
        },
      ]
    : [],
});
</script>

<template>
  <LandingHero />
  <LandingCurrencies />
  <LandingFeatures />
  <LandingWorkflow />
  <LandingFaq />
  <LandingCta />
</template>
