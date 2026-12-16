import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";

/** A record that doesn't exist, or belongs to another business: staff can't tell which (AC-07). */
export default function StaffNotFound() {
  return (
    <>
      <PageHeader title="We couldn’t find that" />
      <p className="text-ink-muted">The link may be wrong, or it may have been removed. Use the menu above, or go back to the overview.</p>
      <div>
        <ButtonLink href="/staff">Go to the overview</ButtonLink>
      </div>
    </>
  );
}
