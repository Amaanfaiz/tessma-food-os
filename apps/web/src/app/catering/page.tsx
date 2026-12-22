import { BackLink } from "@/components/storefront/BackLink";
import { CateringForm } from "@/components/storefront/CateringForm";

export default function CateringPage() {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <header>
        <BackLink href="/order">All kitchens</BackLink>
        <h1 className="mt-2 text-3xl font-bold text-balance text-ink">Catering for your event</h1>
        <p className="mt-2 text-pretty text-ink-muted">Tell us what you’re planning and we’ll get in touch. This isn’t an order yet, and you pay nothing now.</p>
      </header>
      <CateringForm />
    </div>
  );
}
