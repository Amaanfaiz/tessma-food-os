import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackForm } from "./FeedbackForm";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ sendFeedbackAction: send }));

const press = () => userEvent.click(screen.getByRole("button", { name: "Send feedback" }));
const thanks = () => screen.queryByRole("heading", { name: "Thank you for your feedback" });

describe("FeedbackForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for a rating when there is none, and keeps the comment", async () => {
    send.mockResolvedValue({ ok: false, message: "Check the highlighted fields.", fieldErrors: { rating: "Choose a rating." } });
    render(<FeedbackForm orderId="o1" sent={false} />);
    await userEvent.type(screen.getByLabelText(/What should we know/), "Cold rice");
    await press();
    expect(await screen.findByText("Choose a rating.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Very bad/));
    expect((screen.getByLabelText(/What should we know/) as HTMLTextAreaElement).value).toBe("Cold rice");
  });

  it("sends the rating and says thank you, the same for a bad one", async () => {
    send.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ ok: true });
    render(<FeedbackForm orderId="o1" sent={false} />);
    await userEvent.click(screen.getByLabelText(/^Bad/));
    await press();
    expect(await screen.findByText(/couldn’t send your feedback/)).toBeTruthy();
    await press();
    await waitFor(() => expect(thanks()).toBeTruthy());
    expect(send).toHaveBeenLastCalledWith("o1", { rating: 2, comment: "" });
    expect(document.activeElement).toBe(thanks());
  });

  it("doesn't ask again, or take the focus, when it was sent before", () => {
    render(<FeedbackForm orderId="o1" sent />);
    expect(thanks()).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });
});
