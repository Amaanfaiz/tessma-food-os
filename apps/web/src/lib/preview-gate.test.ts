// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PREVIEW_PASSWORD_MIN, previewDecision } from "./preview-gate";

const password = "a-long-preview-password-for-tests"; // synthetic
const basic = (user: string, secret: string) => `Basic ${Buffer.from(`${user}:${secret}`).toString("base64")}`;

describe("preview password", () => {
  it("leaves the site open when no password is set", () => {
    expect(previewDecision(undefined, null)).toBe("open");
    expect(previewDecision("", null)).toBe("open");
  });

  it("closes the site rather than accept a short password", () => {
    expect(previewDecision("x".repeat(PREVIEW_PASSWORD_MIN - 1), basic("a", "x".repeat(PREVIEW_PASSWORD_MIN - 1)))).toBe("misconfigured");
  });

  it("lets in the right password, with any user name", () => {
    expect(previewDecision(password, basic("manager", password))).toBe("allow");
    expect(previewDecision(password, basic("", password))).toBe("allow");
  });

  it("keeps a colon that is part of the password", () => {
    expect(previewDecision(`${password}:x`, basic("u", `${password}:x`))).toBe("allow");
  });

  it("asks again for anything else", () => {
    for (const header of [null, "", "Bearer x", basic("u", "wrong"), basic("u", `${password} `), "Basic !!!", `Basic ${Buffer.from(password).toString("base64")}`]) {
      expect(previewDecision(password, header)).toBe("ask");
    }
  });
});
