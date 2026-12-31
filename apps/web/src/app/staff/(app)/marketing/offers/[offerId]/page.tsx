import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageWords } from "@/components/staff/MessageWords";
import { DraftOffer, StopOffer } from "@/components/staff/OfferForms";
import { MoreLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import type { Discount } from "@/lib/discounts";
import { peopleText } from "@/lib/marketing";
import { formatPence } from "@/lib/money";
import { codeChoices, OFFER_STATUS, reachText, whenText, type Offer } from "@/lib/offers";
import { orderCount } from "@/lib/sales";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function OfferPage({ params }: PageProps<"/staff/marketing/offers/[offerId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading offer…" rows={5} />}>
      <OneOffer params={params} />
    </Suspense>
  );
}

async function OneOffer({ params }: { params: Promise<{ offerId: string }> }) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see offers." />;
  const { offerId } = await params;
  const [result, discounts, locations] = await Promise.all([
    staffGet<Offer>(`/v1/marketing/campaigns/${encodeURIComponent(offerId)}`),
    staffGet<Discount[]>("/v1/discounts"),
    staffGet<Location[]>("/v1/locations"),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const offer = unwrap(result);
  const isDraft = offer.status === "draft";
  const people = offer.people.email + offer.people.sms;
  return (
    <>
      <PageHeader title={isDraft ? "Check your offer" : offer.example.subject} back={{ href: "/staff/marketing", label: "Marketing" }}>
        <div className="flex flex-wrap gap-2">
          <Badge tone="warning">Test mode: nothing is sent</Badge>
          <Badge tone={OFFER_STATUS[offer.status].tone}>{OFFER_STATUS[offer.status].label}</Badge>
        </div>
      </PageHeader>
      {offer.problem && (
        <ErrorState title="The discount code doesn’t work, so this can’t go out. Check it under Discounts, or choose another one." />
      )}
      <div className="grid max-w-5xl items-start gap-8 lg:grid-cols-2">
        <section aria-labelledby="message" className="flex flex-col gap-2 lg:order-2">
          <h2 id="message" className="text-lg font-semibold text-ink">
            What customers get{isDraft && ", as saved"}
          </h2>
          <Card>
            <MessageWords subject={offer.example.subject} body={offer.example.body} />
          </Card>
          <p className="text-sm text-ink-muted">
            {offer.code && "The terms come from the discount code. "}The last lines are always added: people must know how to stop these messages.
          </p>
        </section>
        <div className="flex flex-col gap-6">
          {!isDraft && <Released offer={offer} timeZone={unwrap(locations)[0]?.timeZone ?? "Europe/London"} />}
          {isDraft && (
            <DraftOffer
              id={offer.id}
              initial={{ subject: offer.subject, text: offer.text, discountId: offer.discountId ?? "" }}
              codes={codeChoices(unwrap(discounts), offer.discountId)}
              people={people}
              reach={reachText(offer.people)}
              blocked={offer.problem !== null}
            />
          )}
        </div>
      </div>
    </>
  );
}

function Released({ offer, timeZone }: { offer: Offer; timeZone: string }) {
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-lg font-semibold text-ink">{whenText(offer, timeZone)}</p>
      {offer.status === "scheduled" ? (
        <>
          <p className="text-ink">
            To everyone who says yes to offers at that moment. Now that is {peopleText(offer.people.email + offer.people.sms)}. To change it, stop it first.
          </p>
          <StopOffer id={offer.id} />
        </>
      ) : (
        <MoreLink href="/staff/marketing?view=prepared">See the messages</MoreLink>
      )}
      {offer.used && (
        <p className="text-ink">
          Code {offer.code}: used by {orderCount(offer.used.orders)}, {formatPence(offer.used.givenPence)} given in total.
        </p>
      )}
    </Card>
  );
}
