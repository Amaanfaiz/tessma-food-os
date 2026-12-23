import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NewMessage } from "@/lib/messages";
import { Messages } from "./Messages";

const show = (onSend: (message: NewMessage) => Promise<string | null>) =>
  render(<Messages messages={[]} me="customer" otherName="Your driver" label="Messages" hint="Hint" timeZone="Europe/London" replies={["Please call me."]} onSend={onSend} />);
const field = () => screen.getByLabelText<HTMLInputElement>("Your message");
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("Messages", () => {
  it("keeps what was typed when sending fails, and repeats it with the same key", async () => {
    const onSend = vi.fn<(message: NewMessage) => Promise<string | null>>();
    onSend.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("Too many.").mockResolvedValue(null);
    show(onSend);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
    await userEvent.type(field(), " Blue door ");
    await press("Send");
    expect(screen.getByRole("alert").textContent).toContain("No connection.");
    expect(field().value).toBe(" Blue door ");
    await press("Send");
    expect(screen.getByRole("alert").textContent).toContain("Too many.");
    await userEvent.type(field(), "{Enter}");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field().value).toBe("");
    const sent = onSend.mock.calls.map(([m]) => m);
    expect(sent.map((m) => m.text)).toEqual(["Blue door", "Blue door", "Blue door"]);
    expect(new Set(sent.map((m) => m.key)).size).toBe(1);
  });

  it("a quick reply leaves a half-written message alone, and is new each time", async () => {
    const onSend = vi.fn<(message: NewMessage) => Promise<string | null>>().mockResolvedValue(null);
    show(onSend);
    await userEvent.type(field(), "The bl");
    await press("Please call me.");
    await press("Please call me.");
    expect(field().value).toBe("The bl");
    expect(new Set(onSend.mock.calls.map(([m]) => m.key)).size).toBe(2);
  });
});
