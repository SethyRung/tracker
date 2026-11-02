import { describe, expect, it } from "vitest";
import { normalizeNationalPhone } from "../../shared/utils/phone-country";

describe("national phone numbers", () => {
  it.each([
    ["KH", "012 345 678", "+85512345678"],
    ["KH", "12 345 678", "+85512345678"],
    ["KH", "+855 12 345 678", "+85512345678"],
    ["KH", "+855 012 345 678", "+85512345678"],
    ["KH", "0974588804", "+855974588804"],
    ["US", "(202) 555-0123", "+12025550123"],
    ["GB", "020 7946 0018", "+442079460018"],
    ["IT", "02 1234 5678", "+390212345678"],
  ])("normalizes %s %s", (country, number, expected) => {
    expect(normalizeNationalPhone(number, country)).toBe(expected);
  });

  it.each([
    ["KH", ""],
    ["KH", "012abc345678"],
    ["KH", "+1 202 555 0123"],
    ["XX", "012345678"],
  ])("rejects invalid input %s %s", (country, number) => {
    expect(normalizeNationalPhone(number, country)).toBeNull();
  });
});
