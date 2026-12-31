import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DraftOffer, ReleaseOffer } from "./OfferForms";

const { release, save } = vi.hoisted(() => ({ release: vi.fn(), save: vi.fn() }));
vi.mock("@/app/staff/offer-actions", () => ({ releaseOfferAction: release, saveOfferAction: save, stopOfferAction: vi.fn() }));

describe("ReleaseOffer", () => {
  beforeEach(() => void release.mockReset().mockResolvedValue({ status: "saved", attempt: 1 }));

  it("asks before sending now, and says to how many", async () => {
    render(<ReleaseOffer id="o1" people={12} />);
    await userEvent.click(screen.getByRole("button", { name: "Send now…" }));
    expect(screen.getByText(/Send this to 12 customers now\?/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(release).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Send now…" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    expect(release.mock.calls[0].slice(0, 2)).toEqual(["o1", true]);
  });

  it("keeps the day and time next to the error when planning", async () => {
    release.mockImplementation(async (_id: string, _now: boolean, prev: { attempt: number }, data: FormData) => ({
      status: "error", message: "Check the highlighted fields.", fieldErrors: { time: "This time has passed." }, values: Object.fromEntries(data), attempt: prev.attempt + 1,
    }));
    render(<ReleaseOffer id="o1" people={12} />);
    await userEvent.type(screen.getByLabelText("Day"), "2026-12-31");
    await userEvent.click(screen.getByRole("button", { name: "Plan it" }));
    expect(await screen.findByText("This time has passed.")).toBeTruthy();
    expect(release.mock.calls[0][1]).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>("Day").value).toBe("2026-12-31");
  });
});

describe("DraftOffer", () => {
  it("can't send words that aren't saved", async () => {
    save.mockImplementation(async (_id: string, prev: { attempt: number }, data: FormData) => ({ status: "saved", message: "Offer saved.", values: Object.fromEntries(data), attempt: prev.attempt + 1 }));
    render(<DraftOffer id="o1" initial={{ subject: "S", text: "T", discountId: "" }} codes={[]} people={1} reach="1 customer" blocked={false} />);
    expect(screen.getByRole("button", { name: "Send now…" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Text"), " more");
    expect(screen.queryByRole("button", { name: "Send now…" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("button", { name: "Send now…" })).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Text").value).toBe("T more");
  });
});
