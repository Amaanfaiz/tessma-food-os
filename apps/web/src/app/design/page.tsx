import type { Metadata } from "next";
import Link from "next/link";
import { GalleryInteractive } from "@/components/design/GalleryInteractive";
import { Swatch } from "@/components/design/Swatch";
import { AllergenList } from "@/components/ui/AllergenList";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CustomerTheme } from "@/components/ui/CustomerTheme";
import { Price } from "@/components/ui/Price";
import { COLOURS, CUSTOMER_COLOURS } from "@/design/colours";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";

export const metadata: Metadata = { title: "Design system · Tessma Food OS", robots: { index: false } };

// Synthetic sample brand colours, as stored per brand in the database.
const BRAND_SAMPLES: [string, string][] = [
  ["Burger brand", "#b3261e"],
  ["Chicken brand", "#9a5b00"],
  ["Biryani brand", "#6b3fa0"],
  ["Light brand colour", "#ffd54f"],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = title.toLowerCase().replaceAll(" ", "-");
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-xl font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-12 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary-700">Phase 1 · Day 3</p>
        <h1 className="text-3xl font-bold text-ink">Design system</h1>
        <p className="max-w-2xl text-ink-muted">
          Tokens and components every Tessma screen is built from. Colours are checked for WCAG 2.2 AA
          by automated tests. See also the{" "}
          <Link href="/design/storefront" className="font-medium text-primary-600 underline">
            storefront design
          </Link>
          .
        </p>
      </header>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {COLOURS.map(([name, hex]) => (
            <Swatch key={name} name={name} hex={hex} />
          ))}
        </ul>
      </Section>

      <CustomerTheme className="space-y-6 rounded-lg p-4 sm:p-6">
        <Section title="Customer look">
          <p className="max-w-2xl text-ink-muted">
            The ordering pages use the same components with warmer colours, serif headings and rounder shapes. Staff
            screens keep the plain look shown in the rest of this page. Only these colours change:
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CUSTOMER_COLOURS.map(([name, hex]) => (
              <Swatch key={name} name={name} hex={hex} />
            ))}
          </ul>
          <div className="grid gap-4 md:grid-cols-2">
            <BrandTheme color="#b3261e">
              <Card className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold text-ink">Example dish</h3>
                  <Badge tone="accent">New</Badge>
                </div>
                <p className="text-sm text-ink-muted">A short description, on up to two lines.</p>
                <AllergenList allergens={["cereals_gluten", "milk"]} />
                <div className="flex items-center justify-between gap-3">
                  <Price pence={850} />
                  <Button variant="accent">Add</Button>
                </div>
              </Card>
            </BrandTheme>
            <Card className="space-y-4">
              <TextField label="Name" name="gallery-name" hint="An example hint." />
              <div className="flex flex-wrap gap-3">
                <Button size="lg">Main action</Button>
                <Button size="lg" variant="secondary">
                  Second action
                </Button>
              </div>
            </Card>
          </div>
          <GalleryInteractive />
        </Section>
      </CustomerTheme>

      <Section title="Brand accents">
        <p className="text-ink-muted">
          Each brand stores its own colour. Text on it is chosen automatically (white or black), so it
          always reaches 4.5:1, even for light colours.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BRAND_SAMPLES.map(([name, hex]) => (
            <BrandTheme key={name} color={hex}>
              <Card className="space-y-3">
                <p className="font-semibold text-ink">{name}</p>
                <Badge tone="accent">New</Badge>
                <Button variant="accent" fullWidth>
                  Add to basket
                </Button>
              </Card>
            </BrandTheme>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <Card className="space-y-2">
          <p className="font-heading text-3xl font-bold">Page title · 30px bold</p>
          <p className="text-xl font-bold">Section title · 20px bold</p>
          <p className="text-lg font-semibold">Card title · 18px semibold</p>
          <p className="text-base">Body · 16px. Never smaller for reading text.</p>
          <p className="text-sm text-ink-muted">Secondary · 14px muted. Hints and metadata only.</p>
        </Card>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Cancel order</Button>
          <Button disabled>Disabled</Button>
          <Button size="lg">Large · 48px</Button>
        </div>
        <GalleryInteractive />
      </Section>

      <Section title="Badges">
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          <Badge tone="success">Ready</Badge>
          <Badge tone="warning">Preparing</Badge>
          <Badge tone="danger">Sold out</Badge>
          <Badge tone="info">Scheduled</Badge>
        </div>
      </Section>

      <Section title="Prices and allergens">
        <Card className="space-y-2">
          <p>
            <Price pence={895} />
          </p>
          <p>
            <Price pence={795} was={895} />
          </p>
          <AllergenList allergens={["cereals_gluten", "milk", "mustard", "sesame"]} />
          <AllergenList allergens={[]} />
        </Card>
      </Section>

      <Section title="States">
        <div className="grid gap-4 md:grid-cols-3">
          <LoadingState label="Loading menu" rows={2} />
          <EmptyState title="No dishes in this category yet">Check back soon.</EmptyState>
          <ErrorState title="The menu couldn’t be loaded">Check your connection and try again.</ErrorState>
        </div>
      </Section>
    </main>
  );
}
