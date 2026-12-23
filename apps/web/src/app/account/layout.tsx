import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Your account · Tessma Food OS", template: "%s · Tessma Food OS" },
  robots: { index: false },
};

/** The same header, notice and look as the ordering pages. */
export { default } from "../order/layout";
