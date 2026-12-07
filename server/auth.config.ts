import { APIError, createAuthMiddleware } from "better-auth/api";
import { defineServerAuth } from "@nuxtjs/better-auth/config";
import type { ServerAuthConfig } from "@nuxtjs/better-auth/config";
import { normalizeInternationalPhone, normalizePhoneParts } from "../shared/utils/phone-country";

export const authOptions = {
  user: {
    additionalFields: { phone: { type: "string", required: false } },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email" && ctx.path !== "/update-user") {
        return;
      }

      const input: unknown = ctx.body;
      const body = input && typeof input === "object" ? input : {};
      const phoneInput = "phone" in body ? body.phone : undefined;
      const phone =
        ctx.path === "/sign-up/email"
          ? "phonePrefix" in body &&
            "phoneNumber" in body &&
            typeof body.phonePrefix === "string" &&
            typeof body.phoneNumber === "string"
            ? normalizePhoneParts(body.phonePrefix, body.phoneNumber)
            : null
          : typeof phoneInput === "string"
            ? normalizeInternationalPhone(phoneInput)
            : null;
      if (
        (ctx.path === "/sign-up/email" || (phoneInput !== undefined && phoneInput !== null)) &&
        !phone
      ) {
        throw new APIError("BAD_REQUEST", { message: "Use a valid international phone number" });
      }
      if (ctx.path === "/update-user") {
        return phoneInput !== undefined ? { context: { body: { ...body, phone } } } : undefined;
      }
      const name = "name" in body && typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        throw new APIError("BAD_REQUEST", { message: "Name is required" });
      }

      return {
        context: {
          body: { ...body, name, phone },
        },
      };
    }),
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    requireEmailVerification: false,
    sendResetPassword: async ({ user, url }) => {
      sendPasswordResetEmail({ to: user.email, name: user.name, url });
    },
  },
} satisfies ServerAuthConfig;

export default defineServerAuth(authOptions);
