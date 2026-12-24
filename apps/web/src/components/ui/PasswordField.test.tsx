import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PasswordField } from "./PasswordField";

describe("PasswordField", () => {
  it("shows what was typed and hides it again, without losing it or sending the form", async () => {
    let sent = 0;
    render(
      <form onSubmit={(e) => { e.preventDefault(); sent += 1; }}>
        <PasswordField label="Password" name="password" error="Use at least 12 characters." />
      </form>,
    );
    const input = screen.getByLabelText<HTMLInputElement>("Password");
    expect(input.type).toBe("password");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    await userEvent.type(input, "made up words");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect([input.type, input.value]).toEqual(["text", "made up words"]);
    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect([input.type, input.value, sent]).toEqual(["password", "made up words", 0]);
  });
});
