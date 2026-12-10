import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AllergenList } from "./AllergenList";
import { BrandTheme } from "./BrandTheme";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { FormAlert } from "./FormAlert";
import { Price } from "./Price";
import { QuantityStepper } from "./QuantityStepper";
import { TextField } from "./TextField";

describe("Button", () => {
  it("is a non-submitting button by default", () => {
    render(<Button>Add</Button>);
    expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("type", "button");
  });

  it("blocks presses and says it is busy while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading loadingLabel="Placing order…" onClick={onClick}>
        Place order
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Placing order…" });
    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Price", () => {
  it("shows pounds and announces a reduced price clearly", () => {
    const { container } = render(<Price pence={795} was={895} />);
    expect(container.textContent).toBe("Was £8.95, now £8.95£7.95");
    expect(screen.getByText("Was £8.95, now").className).toContain("sr-only");
  });
});

describe("AllergenList", () => {
  it("lists allergens by their legal names", () => {
    render(<AllergenList allergens={["cereals_gluten", "milk"]} />);
    expect(screen.getByText(/Cereals containing gluten, Milk/)).toBeTruthy();
  });

  it("says so explicitly when none are declared", () => {
    render(<AllergenList allergens={[]} />);
    expect(screen.getByText("No allergens declared.")).toBeTruthy();
  });
});

describe("QuantityStepper", () => {
  function Harness() {
    const [n, setN] = useState(1);
    return <QuantityStepper value={n} onChange={setN} max={3} label="Burger" />;
  }

  it("counts within its limits", async () => {
    render(<Harness />);
    const dec = screen.getByRole("button", { name: "Decrease quantity of Burger" });
    const inc = screen.getByRole("button", { name: "Increase quantity of Burger" });
    expect(dec).toHaveProperty("disabled", true);
    await userEvent.click(inc);
    await userEvent.click(inc);
    expect(screen.getByRole("status").textContent).toBe("3");
    expect(inc).toHaveProperty("disabled", true);
    expect(screen.getByRole("group", { name: "Quantity of Burger" })).toBeTruthy();
  });
});

describe("BrandTheme", () => {
  it("sets the accent and a readable text colour", () => {
    render(
      <BrandTheme color="#ffd54f">
        <span>inside</span>
      </BrandTheme>,
    );
    const wrapper = screen.getByText("inside").parentElement as HTMLElement;
    expect(wrapper.style.getPropertyValue("--accent")).toBe("#ffd54f");
    expect(wrapper.style.getPropertyValue("--on-accent")).toBe("#000000");
  });
});

describe("TextField", () => {
  it("links the label, hint and error to the input", () => {
    render(<TextField label="Slug" name="slug" hint="Lower-case letters." error="Already used." defaultValue="x" />);
    const input = screen.getByLabelText("Slug");
    expect(input.getAttribute("name")).toBe("slug");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")!.split(" ");
    expect(describedBy.map((id) => document.getElementById(id)?.textContent)).toEqual(["Lower-case letters.", "! Already used."]);
  });

  it("is not marked invalid without an error, and renders a textarea when multiline", () => {
    render(<TextField label="Description" name="description" multiline />);
    const area = screen.getByLabelText("Description");
    expect(area.tagName).toBe("TEXTAREA");
    expect(area.hasAttribute("aria-invalid")).toBe(false);
    expect(area.hasAttribute("multiline")).toBe(false);
  });
});

describe("Checkbox", () => {
  it("is labelled and described", async () => {
    render(<Checkbox name="isActive" label="Active" description="Hidden when off." />);
    const box = screen.getByRole("checkbox", { name: "Active", description: "Hidden when off." });
    await userEvent.click(screen.getByText("Active"));
    expect(box).toHaveProperty("checked", true);
  });
});

describe("FormAlert", () => {
  it("announces errors as alerts and success as status, nothing when idle", () => {
    const { rerender, container } = render(<FormAlert state={{ status: "idle", attempt: 0 }} />);
    expect(container.innerHTML).toBe("");
    rerender(<FormAlert state={{ status: "error", message: "Check the highlighted fields.", attempt: 1 }} />);
    expect(screen.getByRole("alert").textContent).toBe("Check the highlighted fields.");
    rerender(<FormAlert state={{ status: "saved", message: "Saved.", attempt: 2 }} />);
    expect(screen.getByRole("status").textContent).toBe("Saved.");
  });
});
