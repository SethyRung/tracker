import { describe, expect, it } from "vitest";
import { humaniseAuthError } from "../../app/utils/auth-error";

describe("humaniseAuthError", () => {
  it("omits a message that repeats the title", () => {
    const error = humaniseAuthError({
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Invalid email or password",
    });

    expect(error?.title).toBe("Invalid email or password");
    expect(error?.description).toBeUndefined();
  });

  it("keeps a message that adds detail", () => {
    const error = humaniseAuthError({ message: "Failed to fetch" });

    expect(error?.description).toBe("Failed to fetch");
  });
});
