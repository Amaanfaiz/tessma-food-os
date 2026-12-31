import Link from "next/link";
import { Suspense } from "react";
import { MarketingForm, RunMarketing } from "@/components/staff/MarketingForms";
import { MessageWords } from "@/components/staff/MessageWords";
import { ButtonLink, MoreLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
import type { Location } from "@/lib/api";
import { CHANNELS, dateTimeText } from "@/lib/customer-list";
import type { Discount } from "@/lib/discounts";
import { KINDS, MESSAGE_LABELS, peopleText, PROBLEMS, type MarketingRule, type MarketingView, type PreparedMessage, type PreparedPage } from "@/lib/marketing";
import { OFFER_STATUS, whenText, type OfferSummary } from "@/lib/offers";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

type Props = PageProps<"/staff/marketing">;

export default function MarketingPage(props: Props) {
  return (
    <>
      <PageHeader title="Marketing">
        <Badge tone="warning">Test mode: nothing is sent</Badge>
      </PageHeader>
      <Suspense fallback={<LoadingState label="Loading messages…" rows={5} />}>
        <Marketing {...props} />
      </Suspense>
    </>
  );
}

async function Marketing({ searchParams }: Props) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see marketing messages." />;
  const query = await searchParams;
  const view = unwrap(await staffGet<MarketingView>("/v1/marketing"));
  const total = view.rules.reduce((sum, r) => sum + r.prepared, 0);
  const rule = view.rules.find((r) => r.kind === query.view) ?? null;
  const isPrepared = !rule && query.view === "prepared";
  const isOffers = !rule && !isPrepared;
  const tab = (key: string, label: string, current: boolean) => ({ href: `/staff/marketing?view=${key}`, label, current });
  return (
    <>
      <p className="max-w-2xl text-pretty text-ink">
        {isOffers
          ? "Write an offer and send it to everyone who said yes to offers, now or at a time you choose. By email if they allow it, otherwise by text."
          : `Automatic messages for customers who said yes to offers. By email if they allow it, otherwise by text. Not within ${view.limits.oneInDays} days of another message, except for a birthday. They are prepared here so you can check them.`}
      </p>
      <Tabs
        label="Marketing messages"
        tabs={[tab("offers", "Offers", isOffers), ...view.rules.map((r) => tab(r.kind, `${KINDS[r.kind].label}: ${r.isActive ? "on" : "off"}`, r === rule)), tab("prepared", `Prepared (${total.toLocaleString("en-GB")})`, isPrepared)]}
      />
      {rule && <Rule rule={rule} limits={view.limits} />}
      {isOffers && <Offers />}
      {isPrepared && <Prepared cursor={typeof query.cursor === "string" ? query.cursor : null} />}
    </>
  );
}

async function Offers() {
  const [offers, locations] = await Promise.all([staffGet<OfferSummary[]>("/v1/marketing/campaigns"), staffGet<Location[]>("/v1/locations")]);
  const timeZone = unwrap(locations)[0]?.timeZone ?? "Europe/London";
  const list = unwrap(offers);
  return (
    <>
      <div>
        <ButtonLink href="/staff/marketing/offers/new">Write an offer</ButtonLink>
      </div>
      {list.length === 0 ? (
        <EmptyState title="No offers yet">For Christmas or New Year, for example. Nothing goes out until you say so.</EmptyState>
      ) : (
        <ul className="flex max-w-3xl flex-col gap-3">
          {list.map((o) => (
            <li key={o.id}>
              <Card className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/staff/marketing/offers/${o.id}`} className="inline-flex min-h-11 items-center break-words text-lg font-semibold text-primary-700 underline">
                    {o.subject}
                  </Link>
                  <Badge tone={OFFER_STATUS[o.status].tone}>{OFFER_STATUS[o.status].label}</Badge>
                </div>
                <p className="text-ink">{whenText(o, timeZone)}</p>
                {o.code && <p className="text-sm text-ink-muted">Code {o.code}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function Rule({ rule, limits }: { rule: MarketingRule; limits: MarketingView["limits"] }) {
  const discounts = unwrap(await staffGet<Discount[]>("/v1/discounts"));
  // Codes that work now, and the one that was chosen, whatever has become of it.
  const codes = discounts.filter((d) => d.status === "active" || d.id === rule.discountId).map(({ id, code }) => ({ id, code }));
  return (
    <>
      <p className="text-ink">{KINDS[rule.kind].about(rule, limits)}</p>
      {rule.problem && <ErrorState title={PROBLEMS[rule.problem]} />}
      <div className="grid max-w-5xl items-start gap-8 lg:grid-cols-2">
        <MarketingForm key={rule.kind} rule={rule} codes={codes} />
        <div className="flex flex-col gap-4">
          <p className="text-ink">
            <strong className="font-bold">{peopleText(rule.dueNow)}</strong> would get this now{rule.isActive ? "" : " if it were on"}. {rule.prepared.toLocaleString("en-GB")} prepared so far.
          </p>
          <section aria-labelledby="example" className="flex flex-col gap-2">
            <h2 id="example" className="text-lg font-semibold text-ink">
              Example, as saved
            </h2>
            <Card>
              <MessageWords subject={rule.example.subject} body={rule.example.body} />
            </Card>
            <p className="text-sm text-ink-muted">The last lines are always added: people must know how to stop these messages.</p>
          </section>
        </div>
      </div>
    </>
  );
}

async function Prepared({ cursor }: { cursor: string | null }) {
  const [page, locations] = await Promise.all([
    staffGet<PreparedPage>(`/v1/marketing/messages${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
    staffGet<Location[]>("/v1/locations"),
  ]);
  const { messages, nextCursor } = unwrap(page);
  const timeZone = unwrap(locations)[0]?.timeZone ?? "Europe/London";
  return (
    <>
      <RunMarketing />
      {messages.length === 0 ? (
        <EmptyState title="Nothing prepared yet">Switch a message on, then press “Prepare now” or wait up to 15 minutes.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {messages.map((m) => (
            <li key={m.id}>
              <Message message={m} timeZone={timeZone} />
            </li>
          ))}
        </ul>
      )}
      {nextCursor && <MoreLink href={`/staff/marketing?view=prepared&cursor=${nextCursor}`}>Older messages</MoreLink>}
    </>
  );
}

function Message({ message: m, timeZone }: { message: PreparedMessage; timeZone: string }) {
  return (
    <Card className="flex max-w-3xl flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">
          {m.customer ? (
            <Link href={`/staff/customers/${m.customer.id}`} className="inline-flex min-h-11 items-center text-primary-700 underline">
              {m.customer.name}
            </Link>
          ) : (
            "A customer"
          )}
        </h2>
        <Badge>{MESSAGE_LABELS[m.kind]}</Badge>
      </div>
      {m.body === null ? <p className="text-ink-muted">Birthdays are private, so the name and the words aren’t shown.</p> : <MessageWords subject={m.subject} body={m.body} />}
      <p className="text-sm text-ink-muted">
        {CHANNELS[m.channel]} · prepared {dateTimeText(m.at, timeZone)} · not sent
      </p>
    </Card>
  );
}
