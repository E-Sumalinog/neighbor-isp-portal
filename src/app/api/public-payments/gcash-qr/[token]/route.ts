import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashManualPaymentToken } from "@/lib/manual-gcash";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const tokenHash = hashManualPaymentToken(token);
  if (!tokenHash) {
    return NextResponse.json({ error: "Payment link not found" }, {
      status: 404,
    });
  }

  try {
    const attempt = await prisma.paymentAttempt.findUnique({
      where: { publicTokenHash: tokenHash },
      include: {
        invoice: {
          select: { status: true },
        },
      },
    });
    if (
      !attempt ||
      attempt.provider !== "GCASH_MANUAL" ||
      attempt.organizationId !== process.env.GCASH_ORGANIZATION_ID?.trim() ||
      attempt.status !== "PENDING" ||
      (attempt.invoice.status !== "UNPAID" &&
        attempt.invoice.status !== "PAST_DUE")
    ) {
      return NextResponse.json({ error: "Payment QR is no longer available" }, {
        status: 404,
      });
    }

    const image = await readFile(
      join(process.cwd(), "private-assets", "gcash-receiver-qr.png")
    );
    const download = new URL(request.url).searchParams.get("download") === "1";
    return new Response(image, {
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(image.byteLength),
        "Content-Disposition": `${
          download ? "attachment" : "inline"
        }; filename="gcash-receiver-qr.png"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/public-payments/gcash-qr/[token] error:", error);
    return NextResponse.json(
      { error: "Payment QR is not available on this server" },
      { status: 503 }
    );
  }
}
