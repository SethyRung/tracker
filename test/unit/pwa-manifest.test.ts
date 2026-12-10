import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const manifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  short_name: z.string().min(1),
  description: z.string().min(1),
  start_url: z.string().min(1),
  scope: z.string().min(1),
  display: z.string().min(1),
  orientation: z.string().min(1),
  theme_color: z.string().min(1),
  background_color: z.string().min(1),
  color_scheme_dark: z.object({
    theme_color: z.string().min(1),
    background_color: z.string().min(1),
  }),
  icons: z.array(
    z.object({
      src: z.string().min(1),
      sizes: z.string().min(1),
      type: z.string().min(1),
      purpose: z.string().optional(),
    }),
  ),
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PUBLIC_DIR = resolve(process.cwd(), "public");

function loadManifest() {
  const raw = readFileSync(resolve(PUBLIC_DIR, "manifest.webmanifest"), "utf8");
  return manifestSchema.parse(JSON.parse(raw));
}

function readPngDimensions(filePath: string) {
  const bytes = readFileSync(filePath);
  expect(bytes.subarray(0, 8)).toEqual(PNG_SIGNATURE);
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

describe("PWA manifest and icons", () => {
  it("defines valid manifest metadata", () => {
    const manifest = loadManifest();

    expect(manifest.name).toBe("Tracker");
    expect(manifest.short_name).toBe("Tracker");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#a1a1aa");
    expect(manifest.background_color).toBe(manifest.theme_color);
    expect(manifest.color_scheme_dark).toEqual({
      theme_color: "#18181b",
      background_color: "#18181b",
    });
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  });

  it("ships PNG icons matching every declared size and apple-touch-icon", () => {
    const manifest = loadManifest();

    for (const icon of manifest.icons) {
      expect(icon.type).toBe("image/png");
      const [width, height] = icon.sizes.split("x").map(Number);
      const filePath = resolve(PUBLIC_DIR, icon.src.replace(/^\//, ""));
      expect(readPngDimensions(filePath)).toEqual({ width, height });
    }

    expect(readPngDimensions(resolve(PUBLIC_DIR, "apple-touch-icon.png"))).toEqual({
      width: 180,
      height: 180,
    });
  });

  it("ships paired light and dark startup images at their native dimensions", () => {
    const directory = resolve(PUBLIC_DIR, "splash");
    const images = readdirSync(directory);
    expect(images).toContain("1179x2556-light.png");

    for (const image of images) {
      const size = image.split("-")[0]!;
      const [width, height] = size.split("x").map(Number);
      expect(images).toContain(`${size}-light.png`);
      expect(images).toContain(`${size}-dark.png`);
      expect(readPngDimensions(resolve(directory, image))).toEqual({ width, height });
    }
  });
});
