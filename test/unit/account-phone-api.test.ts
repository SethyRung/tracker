import { mockEvent, responseData } from "./api-fixtures";
import type { default as UpdateHandler } from "../../server/api/account/index.patch";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiResponseCode } from "../../shared/types/response";
import { normalizeInternationalPhone } from "../../shared/utils/contact";

const auth = vi.hoisted(() => ({ profile: { name: "Sokha", phone: null as string | null } }));

let update: typeof UpdateHandler;

beforeAll(async () => {
  vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
  vi.stubGlobal("requireUserSession", async () => ({ user: { id: "user-a" } }));
  vi.stubGlobal(
    "readValidatedBody",
    <Result>(event: { body: unknown }, parse: (body: unknown) => Result) => parse(event.body),
  );
  vi.stubGlobal("serverAuth", () => ({
    api: {
      updateUser: async ({ body }: { body: typeof auth.profile }) =>
        Object.assign(auth.profile, body),
    },
  }));
  vi.stubGlobal("refreshSessionCookieCache", async () => {});
  vi.stubGlobal("ApiResponseCode", ApiResponseCode);
  vi.stubGlobal("normalizeInternationalPhone", normalizeInternationalPhone);
  vi.stubGlobal("createResponse", (status: unknown, data?: unknown) => ({ status, data }));
  update = (await import("../../server/api/account/index.patch")).default;
});

afterAll(() => vi.unstubAllGlobals());

describe("account phone", () => {
  it("allows an existing user to save an international phone number", async () => {
    const response = await update(mockEvent({ body: { name: "Sokha", phone: "+855 12 345 678" } }));
    expect(response.status.code).toBe(ApiResponseCode.Success);
    expect(response.data).toMatchObject({ name: "Sokha", phone: "+85512345678" });
  });

  it("drops the domestic prefix before saving and returning the phone", async () => {
    const response = await update(mockEvent({ body: { name: "Sokha", phone: "+855 0974588804" } }));
    expect(auth.profile.phone).toBe("+855974588804");
    expect(responseData(response).phone).toBe("+855974588804");
  });
});
