import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Customer } from "@/lib/customer";
import { OffersForm, SignUpForm } from "./AccountForms";

const actions = vi.hoisted(() => ({ signUpAction: vi.fn(), saveOffersAction: vi.fn(), saveDetailsAction: vi.fn(), customerSignInAction: vi.fn(), changeCustomerPasswordAction: vi.fn(), deleteAccountAction: vi.fn() }));
vi.mock("@/app/account/actions", () => actions);

const wording = { version: "v1", email: "Yes, email me.", sms: "Yes, text me." };
const customer: Customer = { id: "c1", name: "Sam", email: "sam@example.test", phone: null, birthday: null, offers: { email: true, sms: false } };
const box = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("the boxes for offers", () => {
  beforeEach(() => void Object.values(actions).forEach((a) => a.mockReset()));

  it("start empty when signing up, and stay as ticked after a mistake elsewhere", async () => {
    actions.signUpAction.mockResolvedValue({ status: "error", message: "Check the highlighted fields.", values: { name: "Sam", offersEmail: "yes", offersSms: "" }, attempt: 1 });
    render(<SignUpForm next="/account" wording={wording} />);
    expect([box("Yes, email me.").checked, box("Yes, text me.").checked]).toEqual([false, false]);
    await userEvent.click(box("Yes, email me."));
    await press("Create account");
    await screen.findByRole("alert");
    const sent = actions.signUpAction.mock.calls[0][1] as FormData;
    expect([sent.get("offersVersion"), sent.get("offersEmail"), sent.get("offersSms")]).toEqual(["v1", "yes", null]);
    expect([box("Yes, email me.").checked, box("Yes, text me.").checked]).toEqual([true, false]);
  });

  it("aren't shown without their text; signing up still works", () => {
    render(<SignUpForm next="/account" wording={null} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
  });

  it("show the current choice in the account, and can be changed", async () => {
    actions.saveOffersAction.mockResolvedValue({ status: "saved", message: "Your choice is saved.", values: { offersEmail: "", offersSms: "" }, attempt: 1 });
    render(<OffersForm customer={customer} wording={wording} />);
    expect([box("Yes, email me.").checked, box("Yes, text me.").checked]).toEqual([true, false]);
    expect(screen.getByText(/we also need your phone number/)).toBeTruthy();
    await userEvent.click(box("Yes, email me."));
    await press("Save my choice");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Your choice is saved."));
    expect((actions.saveOffersAction.mock.calls[0][1] as FormData).get("offersEmail")).toBeNull();
    expect(box("Yes, email me.").checked).toBe(false);
  });
});
