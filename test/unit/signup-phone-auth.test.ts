import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it } from "vitest";
import serverAuthConfig from "../../server/auth.config";

function createAuth() {
  const config = serverAuthConfig({} as never);
  return betterAuth({
    ...config,
    baseURL: "http://localhost:3000",
    secret: "test-secret-at-least-thirty-two-characters-long",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    emailVerification: { sendOnSignUp: false },
  });
}

function signUp(auth: ReturnType<typeof createAuth>, phonePrefix?: unknown, phoneNumber?: unknown) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        name: "Sokha",
        email: "sokha@example.com",
        password: "password123",
        phonePrefix,
        phoneNumber,
      }),
    }),
  );
}

describe("phone number at sign-up", () => {
  it("rejects a sign-up without a phone number", async () => {
    expect((await signUp(createAuth())).status).toBe(400);
  });

  it("accepts separate prefix and number without verification", async () => {
    const response = await signUp(createAuth(), "+855", "12 345 678");
    expect(response.status).toBe(200);
    expect((await response.json()).user.phone).toBe("+85512345678");
  });

  it.each([
    ["+855", "0974588804", "+855974588804"],
    ["+855", "974588804", "+855974588804"],
    ["+44", "020 7946 0018", "+442079460018"],
    ["+39", "02 1234 5678", "+390212345678"],
    ["+7", "+7 800 555 3535", "+78005553535"],
  ])("normalizes %s %s on the server before saving", async (prefix, number, expected) => {
    const response = await signUp(createAuth(), prefix, number);
    expect(response.status).toBe(200);
    expect((await response.json()).user.phone).toBe(expected);
  });

  it.each([
    [undefined, "0974588804"],
    ["+855", undefined],
    ["+855", ""],
    [855, "0974588804"],
    ["+855", 974588804],
    ["+999", "0974588804"],
    ["+855", "+1 202 555 0123"],
  ])("rejects invalid phone parts %s %s", async (prefix, number) => {
    expect((await signUp(createAuth(), prefix, number)).status).toBe(400);
  });

  it("includes the normalized phone in the authenticated session", async () => {
    const auth = createAuth();
    const response = await signUp(auth, "+855", "012 345 678");
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const session = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", { headers: { cookie } }),
    );
    expect((await session.json()).user.phone).toBe("+85512345678");
  });

  it("lets a signed-in user clear their phone number", async () => {
    const auth = createAuth();
    const signUpResponse = await signUp(auth, "+855", "12345678");
    const cookie = signUpResponse.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const update = await auth.handler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers: { cookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ phone: null }),
      }),
    );
    expect(update.status).toBe(200);
    const session = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", { headers: { cookie } }),
    );
    expect((await session.json()).user.phone).toBeNull();
  });
});
