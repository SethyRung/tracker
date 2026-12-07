import { z } from "zod";
import { normalizeInternationalPhone } from "../../../shared/utils/phone-country";

const bodySchema = z.object({
  name: z
    .string("Name is required")
    .trim()
    .min(1, "Name is required")
    .max(80, "Name must be at most 80 characters"),
  phone: z
    .string()
    .refine((value) => !!normalizeInternationalPhone(value), "Use an international phone number")
    .nullable()
    .optional(),
});

export default defineEventHandler(async (event) => {
  await requireUserSession(event);
  const body = await readValidatedBody(event, (value) => bodySchema.parse(value));

  const phone =
    body.phone === undefined
      ? undefined
      : body.phone
        ? normalizeInternationalPhone(body.phone)
        : null;
  const profile = { name: body.name, ...(phone !== undefined && { phone }) };
  await serverAuth().api.updateUser({
    body: profile,
    headers: event.headers,
  });
  await refreshSessionCookieCache(event);

  return createResponse({ code: ApiResponseCode.Success }, profile);
});
