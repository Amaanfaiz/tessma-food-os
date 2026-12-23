import Link from "next/link";
import { Suspense } from "react";
import { SignUpForm } from "@/components/storefront/AccountForms";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/states";
import { afterSignIn, CUSTOMER_SIGN_IN_PATH, withNext } from "@/lib/customer";
import { getOfferWording } from "@/lib/customer-session";

export const metadata = { title: "Create your account" };

export default function SignUpPage({ searchParams }: PageProps<"/account/sign-up">) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">Create your account</h1>
        <p className="mt-2 text-pretty text-ink-muted">Keep your orders in one place and check out faster. You can also order without an account.</p>
      </header>
      <Suspense fallback={<LoadingState label="Loading…" rows={3} />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/sign-up">, "searchParams">) {
  const next = afterSignIn((await searchParams).next);
  const wording = await getOfferWording();
  return (
    <>
      <Card className="p-6">
        <SignUpForm next={next} wording={wording} />
      </Card>
      <p className="text-ink">
        Already have an account?{" "}
        <Link href={withNext(CUSTOMER_SIGN_IN_PATH, next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
