import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MarketingRule } from "@/lib/marketing";
import { MarketingForm, RunMarketing } from "./MarketingForms";

const { save, run } = vi.hoisted(() => ({ save: vi.fn(), run: vi.fn() }));
vi.mock("@/app/staff/marketing-actions", () => ({ saveMarketingAction: save, runMarketingAction: run }));

const rule: MarketingRule = {
  kind: "away", isActive: false, days: 60, subject: "We miss you", text: "Hi {name}", discountId: null, daysRange: { min: 14, max: 180 },
  problem: null, dueNow: 2, prepared: 0, example: { subject: "We miss you", body: "Hi Sam" },
};
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

describe("MarketingForm", () => {
  beforeEach(() => void [save, run].forEach((f) => f.mockReset()));

  it("saves the right message, and keeps what was typed next to the error", async () => {
    save.mockImplementation(async (_kind: string, prev: { attempt: number }, data: FormData) => ({
      status: "error", message: "Check the highlighted fields.", fieldErrors: { days: "Enter 14 to 180." }, attempt: prev.attempt + 1,
      values: { ...Object.fromEntries(data), isActive: String(data.get("isActive") ?? "") },
    }));
    render(<MarketingForm rule={rule} codes={[{ id: "c1", code: "COMEBACK" }]} />);
    await userEvent.clear(field("Days without an order"));
    await userEvent.type(field("Days without an order"), "3");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.selectOptions(screen.getByRole("combobox"), "COMEBACK");
    await userEvent.click(screen.getByRole("button", { name: "Save message" }));
    expect(await screen.findByText("Enter 14 to 180.")).toBeTruthy();
    expect(save.mock.calls[0][0]).toBe("away");
    expect([field("Days without an order").value, screen.getByRole<HTMLInputElement>("checkbox").checked, screen.getByRole<HTMLSelectElement>("combobox").value]).toEqual(["3", true, "c1"]);
  });

  it("says how many were prepared", async () => {
    run.mockResolvedValue({ status: "saved", message: "2 messages prepared. Nothing was sent.", attempt: 1 });
    render(<RunMarketing />);
    await userEvent.click(screen.getByRole("button", { name: "Prepare now" }));
    expect((await screen.findByRole("status")).textContent).toBe("2 messages prepared. Nothing was sent.");
  });
});
