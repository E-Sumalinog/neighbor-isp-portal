import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { hashManualPaymentToken } from "@/lib/manual-gcash";

function PaymentLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12 dark:bg-slate-950">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Loading payment instructions...
      </p>
    </main>
  );
}

export default function ManualGcashPaymentPage({
  params,
}: PageProps<"/pay/[token]">) {
  return (
    <Suspense fallback={<PaymentLoading />}>
      <ManualGcashDetails params={params} />
    </Suspense>
  );
}

async function ManualGcashDetails({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenHash = hashManualPaymentToken(token);
  if (!tokenHash) notFound();

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { publicTokenHash: tokenHash },
    include: {
      invoice: {
        include: {
          organization: {
            select: { name: true },
          },
        },
      },
    },
  });
  if (
    !attempt ||
    attempt.provider !== "GCASH_MANUAL" ||
    attempt.organizationId !== process.env.GCASH_ORGANIZATION_ID?.trim()
  ) {
    notFound();
  }

  const invoice = attempt.invoice;
  const isPaid = invoice.status === "PAID" || attempt.status === "COMPLETED";
  const canPay =
    attempt.status === "PENDING" &&
    (invoice.status === "UNPAID" || invoice.status === "PAST_DUE");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6">
      <section className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
        <header className="border-b border-slate-200 bg-gradient-to-br from-blue-50 to-white px-6 py-6 dark:border-slate-800 dark:from-slate-900 dark:to-slate-900 sm:px-8">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
            {invoice.organization.name}
          </p>
          <h1 className="mt-1 text-2xl font-bold">GCash payment instructions</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Invoice {invoice.invoiceNumber} · {invoice.billingMonth}
          </p>
        </header>

        <div className="grid gap-7 px-6 py-7 sm:px-8 md:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Amount to send
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums">
              ₱{invoice.amount.toString()}
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Due{" "}
              {invoice.dueDate.toLocaleDateString("en-PH", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </p>

            {isPaid ? (
              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                This invoice has already been marked paid. Contact your ISP if
                you have just made a transfer.
              </div>
            ) : canPay ? (
              <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                <li>Scan the QR code using GCash or a compatible QRPh app.</li>
                <li>
                  Verify the recipient details in your app before sending.
                </li>
                <li>
                  Send the exact amount above. Add invoice{" "}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {invoice.invoiceNumber}
                  </strong>{" "}
                  as the reference or note if available.
                </li>
                <li>Keep the transaction reference and payment confirmation.</li>
              </ol>
            ) : (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                This payment link is no longer available. Contact your ISP for
                help.
              </div>
            )}
          </div>

          {canPay && (
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
              <Image
                src={`/api/public-payments/gcash-qr/${token}`}
                alt="GCash receiver QR code"
                width={318}
                height={318}
                unoptimized
                className="h-auto w-full max-w-[318px] rounded-lg bg-white"
              />
              <a
                href={`/api/public-payments/gcash-qr/${token}?download=1`}
                download="gcash-receiver-qr.png"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Download QR
              </a>
              <p className="mt-3 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
                Transfer fees may apply. This page does not confirm payment.
              </p>
            </div>
          )}
        </div>

        {canPay && (
          <footer className="border-t border-amber-200 bg-amber-50/80 px-6 py-5 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100 sm:px-8">
            Your invoice will remain unpaid until the ISP verifies the transfer
            and records it. This QR flow does not send an automatic GCash
            confirmation to the portal. Contact the ISP with your transaction
            reference if the invoice is not updated.
          </footer>
        )}
      </section>
    </main>
  );
}
