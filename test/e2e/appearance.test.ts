import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPage, setup, url } from "@nuxt/test-utils/e2e";
import { request } from "playwright-core";
import { afterAll, expect, it } from "vitest";

const dataDir = mkdtempSync(join(tmpdir(), "tracker-appearance-"));

await setup({
  browser: true,
  dev: true,
  nuxtConfig: { hub: { dir: dataDir, db: { dialect: "postgresql", driver: "pglite" } } },
  env: {
    DATABASE_DRIVER: "pglite",
    NUXT_BETTER_AUTH_SECRET: "local-appearance-test-secret-32-characters",
    NUXT_PUBLIC_ONESIGNAL_APP_ID: "",
    NUXT_PUBLIC_SITE_URL: "",
  },
});

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

it("keeps the selected appearance across sign-in, room settings, reload, and sign-out", async () => {
  const origin = new URL(url("/")).origin;
  const api = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
  const email = "appearance@example.test";
  const password = "appearance-test-password";
  let roomPath: string;

  try {
    const signup = await api.post("/api/auth/sign-up/email", {
      data: { name: "Sokha Test", email, password, phonePrefix: "+855", phoneNumber: "12345678" },
    });
    expect(signup.ok(), await signup.text()).toBe(true);
    const room = await api.post("/api/rooms", { data: { name: "Appearance test room" } });
    expect(room.ok(), await room.text()).toBe(true);
    roomPath = `/rooms/${(await room.json()).data.id}`;
  } finally {
    await api.dispose();
  }

  const page = await createPage("/sign-in", {
    colorScheme: "dark",
    locale: "en-US",
    viewport: { width: 375, height: 812 },
  });
  page.setDefaultTimeout(8000);

  const english = page.getByRole("button", { name: "English", exact: true });
  if (await english.isVisible()) {
    await english.click();
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  }

  const expectAppearance = async (mode: "light" | "dark") => {
    await expect
      .poll(() => page.locator("html").evaluate((html) => getComputedStyle(html).colorScheme))
      .toBe(mode);
    await expect
      .poll(() =>
        page
          .locator('meta[name="theme-color"]')
          .evaluateAll((tags) =>
            tags
              .find((tag) => matchMedia(tag.getAttribute("media") ?? "all").matches)
              ?.getAttribute("content"),
          ),
      )
      .toBe(mode === "dark" ? "#18181b" : "#ffffff");
  };

  async function selectAppearance(current: string, next: string) {
    await page.getByRole("button", { name: `Appearance, ${current}` }).click();
    await page.getByRole("button", { name: next, exact: true }).click();
  }

  await expectAppearance("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expectAppearance("light");
  await selectAppearance("System", "Dark");
  await expectAppearance("dark");

  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(`**${roomPath}`);
  await expectAppearance("dark");
  await page.getByRole("button", { name: /Sokha Test/ }).click();
  await page.getByRole("button", { name: /Appearance Dark/ }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.getByRole("button", { name: /Appearance Light/ }).waitFor();
  await page.emulateMedia({ colorScheme: "dark" });
  await expectAppearance("light");

  await page.reload();
  await expectAppearance("light");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(url("/"));
  await page.getByRole("dialog", { name: "Account" }).waitFor({ state: "hidden" });
  await expectAppearance("light");
  await selectAppearance("Light", "System");
  await expectAppearance("dark");
}, 45_000);
