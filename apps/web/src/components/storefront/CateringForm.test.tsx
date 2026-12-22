import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CateringForm } from "./CateringForm";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/app/catering/actions", () => ({ sendEnquiryAction: send }));

const press = () => userEvent.click(screen.getByRole("button", { name: "Send enquiry" }));
const keys = () => send.mock.calls.map(([key]) => key);

describe("CateringForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows problems at their field, moves there, and keeps what was typed", async () => {
    send.mockResolvedValue({ ok: false, message: "Check the highlighted fields.", fieldErrors: { guests: "Enter 1 to 5000." } });
    render(<CateringForm />);
    await userEvent.type(screen.getByLabelText("Where is it?"), "Village hall");
    await press();
    expect(await screen.findByText("Enter 1 to 5000.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Number of guests"));
    expect((screen.getByLabelText("Where is it?") as HTMLInputElement).value).toBe("Village hall");
  });

  it("repeats the key after a lost connection, but not once the form was changed", async () => {
    send.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<CateringForm />);
    await press();
    expect(await screen.findByText(/it won’t be sent twice/)).toBeTruthy();
    await press();
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(keys()[1]).toBe(keys()[0]);
    await userEvent.type(screen.getByLabelText("Number of guests"), "80");
    await press();
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  it("replaces the form with the reference once it is sent", async () => {
    send.mockResolvedValue({ ok: true, reference: "A1B2C3" });
    render(<CateringForm />);
    await press();
    expect(await screen.findByText("A1B2C3")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: /we’ve got your enquiry/ }));
    expect(screen.queryByLabelText("Name")).toBeNull();
  });
});
