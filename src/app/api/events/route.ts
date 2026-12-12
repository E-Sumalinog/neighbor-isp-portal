import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function encodeEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function GET(request: Request) {
  const organizationId = request.headers.get("x-organization-id");
  if (!organizationId) {
    return NextResponse.json(
      { error: "Organization context is missing" },
      { status: 403 }
    );
  }
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let stopped = false;
      let lastRevision = "";

      const sendUpdate = async () => {
        if (stopped) return;
        const [client, invoice, job, notification] = await Promise.all([
          prisma.client.aggregate({
            where: { organizationId },
            _max: { updatedAt: true },
          }),
          prisma.invoice.aggregate({
            where: { organizationId },
            _max: { updatedAt: true },
          }),
          prisma.routerJob.aggregate({
            where: { client: { organizationId } },
            _max: { updatedAt: true },
          }),
          prisma.notificationOutbox.aggregate({
            where: { organizationId },
            _max: { updatedAt: true },
          }),
        ]);
        const revision = [
          client._max.updatedAt?.toISOString(),
          invoice._max.updatedAt?.toISOString(),
          job._max.updatedAt?.toISOString(),
          notification._max.updatedAt?.toISOString(),
        ].join("|");

        if (revision !== lastRevision) {
          lastRevision = revision;
          controller.enqueue(
            encoder.encode(
              encodeEvent("refresh", {
                revision,
                timestamp: new Date().toISOString(),
              })
            )
          );
        }
      };

      await sendUpdate();
      const interval = setInterval(() => {
        void sendUpdate().catch(() => {
          stopped = true;
          clearInterval(interval);
          controller.close();
        });
      }, 5_000);

      const heartbeat = setInterval(() => {
        if (!stopped) {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        }
      }, 20_000);

      const cleanup = () => {
        stopped = true;
        clearInterval(interval);
        clearInterval(heartbeat);
      };
      request.signal.addEventListener("abort", cleanup, { once: true });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
