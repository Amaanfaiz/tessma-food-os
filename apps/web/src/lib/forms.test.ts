// @vitest-environment node
import { describe, expect, it } from "vitest";
import { formStateFromApi, initialFormState, textValues } from "./forms";

const failure = (code: string, details: { path: string; message: string }[] = [], message = "Some values are not valid.") => ({
  ok: false as const,
  status: 400,
  code,
  message,
  details,
});

describe("formStateFromApi", () => {
  it("puts each field's first message next to that field", () => {
    const state = formStateFromApi(
      failure("validation_failed", [
        { path: "slug", message: "Use lower-case letters." },
        { path: "slug", message: "Second message" },
        { path: "name", message: "Enter a name." },
      ]),
      { name: "", slug: "Bad" },
      initialFormState,
    );
    expect(state).toEqual({
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: { slug: "Use lower-case letters.", name: "Enter a name." },
      values: { name: "", slug: "Bad" },
      attempt: 1,
    });
  });

  it("shows a duplicate slug on the slug field", () => {
    const state = formStateFromApi(failure("conflict", [], "A brand with this slug already exists."), {}, initialFormState);
    expect(state.fieldErrors).toEqual({ slug: "A brand with this slug already exists." });
  });

  it("explains role errors and form-level validation messages", () => {
    expect(formStateFromApi(failure("forbidden"), {}, initialFormState).message).toMatch(/Ask an admin/);
    const empty = formStateFromApi(failure("validation_failed", [{ path: "", message: "Send at least one field to change." }]), {}, initialFormState);
    expect(empty.message).toBe("Send at least one field to change.");
    expect(empty.fieldErrors).toEqual({});
  });
});

describe("textValues", () => {
  it("reads and trims named fields, missing ones as empty", () => {
    const form = new FormData();
    form.set("name", "  Alpha ");
    expect(textValues(form, ["name", "slug"])).toEqual({ name: "Alpha", slug: "" });
  });
});
