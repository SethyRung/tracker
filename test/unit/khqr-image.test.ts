import { describe, expect, it } from "vitest";
import { getKhqrImageType } from "../../server/utils/khqr-image";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK9sAAAAASUVORK5CYII=",
  "base64",
);
const jpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAACAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64",
);

describe("KHQR image validation", () => {
  it("detects PNG and JPEG from the uploaded bytes", () => {
    expect(getKhqrImageType(png)).toBe("image/png");
    expect(getKhqrImageType(jpeg)).toBe("image/jpeg");
  });

  it("rejects SVG, truncated data, and JPEG markers without a frame", () => {
    expect(getKhqrImageType(Buffer.from("<svg></svg>"))).toBeUndefined();
    expect(getKhqrImageType(png.subarray(0, -12))).toBeUndefined();
    expect(getKhqrImageType(jpeg.subarray(0, -2))).toBeUndefined();
    expect(
      getKhqrImageType(Buffer.from("ffd8ffe0000c00000000000000000000ffd9", "hex")),
    ).toBeUndefined();
  });
});
