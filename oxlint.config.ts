import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  plugins: ["typescript", "vue"],
  rules: {
    "@typescript-eslint/no-explicit-any": "off",
    "@typescript-eslint/no-empty-object-type": "off",
    "@typescript-eslint/ban-types": "off",
    "react-hooks/rules-of-hooks": "off",
  },
  overrides: [
    {
      files: ["app/**/*.vue"],
      rules: { "no-undef": "off" },
    },
  ],
  ignorePatterns: cloudflare.ignorePatterns,
});
