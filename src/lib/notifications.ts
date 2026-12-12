import { createTransport } from "nodemailer";
import { prisma } from "@/lib/prisma";
import {
  addManilaCalendarDays,
  buildSevenDayPaymentReminderText,
  formatManilaDate,
} from "@/lib/billing";
import type { Prisma } from "../../generated/prisma/client";

type NotificationDb = Pick<Prisma.TransactionClient, "notificationOutbox">;
type NotificationChannel = "EMAIL" | "TELEGRAM" | "SMS" | "WEBHOOK";
type TestChannel = "EMAIL" | "TELEGRAM";
type NotificationEnvironment = Readonly<Record<string, string | undefined>>;

type NotificationMessage = {
  text: string;
  subject?: string;
  organizationId: string;
  telegramChatId?: string | null;
  email?: string | null;
  phone?: string | null;
};

type NotificationDraft = {
  organizationId: string;
  channel: NotificationChannel;
  recipient?: string;
  subject: string;
  message: string;
};

function isTestMode(env: NotificationEnvironment): boolean {
  return env.NOTIFICATION_TEST_MODE?.trim().toLowerCase() === "true";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character]!;
  });
}

export function buildNotificationEmailHtml(
  subject: string,
  text: string
): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;line-height:1.6;color:#334155;">${escapeHtml(
          paragraph
        ).replace(/\n/g, "<br>")}</p>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;background:#1d4ed8;color:#ffffff;">
                <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:1.5px;">NEIGHBOR ISP</p>
                <p style="margin:8px 0 0;font-size:20px;font-weight:700;">Billing notification</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 20px;font-size:18px;line-height:1.4;color:#0f172a;">${escapeHtml(
                  subject
                )}</h1>
                ${paragraphs}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
                This is an automated message from Neighbor ISP. Please contact your ISP administrator if you need help.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function smtpConfiguration(env: NotificationEnvironment) {
  const host = env.EMAIL_SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(env.EMAIL_SMTP_PORT?.trim() || "465");
  const user = env.EMAIL_SMTP_USER?.trim();
  const password = env.EMAIL_SMTP_PASSWORD?.trim();
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !user || !password) {
    return null;
  }

  const secureValue = env.EMAIL_SMTP_SECURE?.trim().toLowerCase();
  return {
    host,
    port,
    secure: secureValue ? secureValue === "true" : port === 465,
    user,
    password: password.replace(/\s/g, ""),
    from: env.EMAIL_FROM?.trim() || user,
  };
}

function emailMethod(
  env: NotificationEnvironment
): "GMAIL_SMTP" | "WEBHOOK" | null {
  if (smtpConfiguration(env)) return "GMAIL_SMTP";
  return env.EMAIL_WEBHOOK_URL?.trim() ? "WEBHOOK" : null;
}

export function getNotificationSetupStatus(
  env: NotificationEnvironment = process.env
) {
  const testEmail = env.NOTIFICATION_TEST_EMAIL?.trim();
  const telegramBotToken = env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = env.NOTIFICATION_TEST_TELEGRAM_CHAT_ID?.trim();
  const method = emailMethod(env);

  return {
    testMode: isTestMode(env),
    emailReady: Boolean(testEmail && method),
    emailMethod: method,
    telegramReady: Boolean(telegramBotToken && telegramChatId),
  };
}

export function buildNotificationDrafts(
  notification: NotificationMessage,
  env: NotificationEnvironment = process.env
): NotificationDraft[] {
  const subject = notification.subject ?? "Neighbor ISP notification";
  const drafts: NotificationDraft[] = [];

  if (isTestMode(env)) {
    const setup = getNotificationSetupStatus(env);
    const testMessage =
      `[TEST MODE: subscriber delivery is redirected to administrator destinations]\n\n` +
      notification.text;

    if (setup.emailReady) {
      drafts.push({
        organizationId: notification.organizationId,
        channel: "EMAIL",
        recipient: env.NOTIFICATION_TEST_EMAIL!.trim(),
        subject: `[TEST] ${subject}`,
        message: testMessage,
      });
    }

    if (setup.telegramReady) {
      drafts.push({
        organizationId: notification.organizationId,
        channel: "TELEGRAM",
        recipient: env.NOTIFICATION_TEST_TELEGRAM_CHAT_ID!.trim(),
        subject: `[TEST] ${subject}`,
        message: testMessage,
      });
    }

    return drafts;
  }

  if (env.TELEGRAM_BOT_TOKEN?.trim() && notification.telegramChatId) {
    drafts.push({
      organizationId: notification.organizationId,
      channel: "TELEGRAM",
      recipient: notification.telegramChatId,
      subject,
      message: notification.text,
    });
  }

  if (
    notification.email &&
    (smtpConfiguration(env) || env.EMAIL_WEBHOOK_URL?.trim())
  ) {
    drafts.push({
      organizationId: notification.organizationId,
      channel: "EMAIL",
      recipient: notification.email,
      subject,
      message: notification.text,
    });
  }

  if (notification.phone && env.SMS_WEBHOOK_URL?.trim()) {
    drafts.push({
      organizationId: notification.organizationId,
      channel: "SMS",
      recipient: notification.phone,
      subject,
      message: notification.text,
    });
  }

  if (env.NOTIFICATION_WEBHOOK_URL?.trim()) {
    drafts.push({
      organizationId: notification.organizationId,
      channel: "WEBHOOK",
      subject,
      message: notification.text,
    });
  }

  return drafts;
}

export function notificationRetryDelay(attempts: number): number {
  const safeAttempts = Math.max(1, Math.trunc(attempts));
  return Math.min(60_000 * 2 ** (safeAttempts - 1), 15 * 60_000);
}

export async function queueNotification(
  notification: NotificationMessage,
  db: NotificationDb = prisma
): Promise<number> {
  const drafts = buildNotificationDrafts(notification);
  await Promise.all(
    drafts.map((data) => db.notificationOutbox.create({ data }))
  );
  return drafts.length;
}

export async function queueAdminNotification(
  notification: {
    organizationId: string;
    subject: string;
    text: string;
  },
  db: NotificationDb = prisma
): Promise<number> {
  return queueNotification(
    {
      ...notification,
      email: process.env.NOTIFICATION_ADMIN_EMAIL,
      telegramChatId: process.env.NOTIFICATION_ADMIN_TELEGRAM_CHAT_ID,
    },
    db
  );
}

export async function queueTestNotification(
  channel: TestChannel,
  organizationId: string
) {
  const setup = getNotificationSetupStatus();
  if (!setup.testMode) {
    throw new Error("Enable NOTIFICATION_TEST_MODE before sending test messages");
  }
  if (channel === "EMAIL" && !setup.emailReady) {
    throw new Error("Complete the test email and Gmail SMTP configuration first");
  }
  if (channel === "TELEGRAM" && !setup.telegramReady) {
    throw new Error("Configure the Telegram bot token and test chat ID first");
  }

  const recipient =
    channel === "EMAIL"
      ? process.env.NOTIFICATION_TEST_EMAIL!.trim()
      : process.env.NOTIFICATION_TEST_TELEGRAM_CHAT_ID!.trim();
  const dueDate = formatManilaDate(addManilaCalendarDays(new Date(), 7));
  return prisma.notificationOutbox.create({
    data: {
      organizationId,
      channel,
      recipient,
      subject: "[TEST] Payment reminder preview",
      message:
        "[TEST MODE PREVIEW - SAMPLE ONLY]\n\n" +
        `${buildSevenDayPaymentReminderText(
          "Sample Subscriber",
          "NISP-DEMO-001",
          "1,250.00",
          dueDate
        )}\n\n` +
        "You can ignore this sample message. No payment is due and no customer account was contacted.",
    },
  });
}

async function sendEmail(message: {
  recipient: string;
  subject: string;
  text: string;
}) {
  const smtp = smtpConfiguration(process.env);
  if (smtp) {
    const transporter = createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.password },
    });
    await transporter.sendMail({
      from: smtp.from,
      to: message.recipient,
      subject: message.subject,
      text: message.text,
      html: buildNotificationEmailHtml(message.subject, message.text),
    });
    return;
  }

  const emailWebhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  if (!emailWebhookUrl) {
    throw new Error("Gmail SMTP or EMAIL_WEBHOOK_URL is not configured");
  }
  const response = await fetch(emailWebhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      channel: "EMAIL",
      recipient: message.recipient,
      subject: message.subject,
      text: message.text,
    }),
  });
  if (!response.ok) {
    throw new Error(`Email webhook returned HTTP ${response.status}`);
  }
}

export async function processNotificationOutbox(
  limit = 25,
  organizationId?: string,
  onlyNotificationId?: string
) {
  const now = new Date();
  const testMode = isTestMode(process.env);
  const messages = await prisma.notificationOutbox.findMany({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...(onlyNotificationId ? { id: onlyNotificationId } : {}),
      status: { in: ["PENDING", "FAILED"] },
      attempts: { lt: 5 },
      nextAttemptAt: { lte: now },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;

  for (const message of messages) {
    const testRecipient =
      message.channel === "EMAIL"
        ? process.env.NOTIFICATION_TEST_EMAIL?.trim()
        : message.channel === "TELEGRAM"
          ? process.env.NOTIFICATION_TEST_TELEGRAM_CHAT_ID?.trim()
          : null;

    if (testMode && (!testRecipient || !["EMAIL", "TELEGRAM"].includes(message.channel))) {
      await prisma.notificationOutbox.update({
        where: { id: message.id },
        data: {
          status: "FAILED",
          attempts: 5,
          lastError:
            "Suppressed in test mode; no subscriber or non-test destination was contacted.",
        },
      });
      failed += 1;
      continue;
    }

    const recipient = testMode ? testRecipient : message.recipient;
    await prisma.notificationOutbox.update({
      where: { id: message.id },
      data: {
        status: "PROCESSING",
        attempts: { increment: 1 },
        ...(recipient ? { recipient } : {}),
      },
    });

    try {
      if (message.channel === "TELEGRAM") {
        const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
        if (!botToken || !recipient) {
          throw new Error("Telegram bot token or recipient chat ID is missing");
        }
        const response = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: recipient,
              text: message.message,
              disable_web_page_preview: true,
            }),
          }
        );
        const result = (await response.json().catch(() => null)) as
          | { ok?: boolean; description?: string }
          | null;
        if (!response.ok || result?.ok !== true) {
          throw new Error(
            result?.description || `Telegram returned HTTP ${response.status}`
          );
        }
      } else if (message.channel === "WEBHOOK") {
        if (testMode) {
          throw new Error("Generic webhooks are disabled in notification test mode");
        }
        const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
        if (!webhookUrl) {
          throw new Error("Notification webhook URL is missing");
        }
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: message.subject,
            text: message.message,
          }),
        });
        if (!response.ok) {
          throw new Error(
            `Notification webhook returned HTTP ${response.status}`
          );
        }
      } else if (message.channel === "EMAIL") {
        if (!recipient) {
          throw new Error("Email recipient is missing");
        }
        await sendEmail({
          recipient,
          subject: message.subject,
          text: message.message,
        });
      } else if (message.channel === "SMS") {
        if (testMode) {
          throw new Error("SMS is disabled in notification test mode");
        }
        const smsWebhookUrl = process.env.SMS_WEBHOOK_URL?.trim();
        if (!smsWebhookUrl || !recipient) {
          throw new Error("SMS webhook configuration or recipient is missing");
        }
        const response = await fetch(smsWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: "SMS",
            recipient,
            text: message.message,
          }),
        });
        if (!response.ok) {
          throw new Error(`SMS webhook returned HTTP ${response.status}`);
        }
      } else {
        throw new Error(`Unsupported notification channel: ${message.channel}`);
      }

      await prisma.notificationOutbox.update({
        where: { id: message.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          lastError: null,
        },
      });
      sent += 1;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown delivery error";
      const attempts = message.attempts + 1;
      await prisma.notificationOutbox.update({
        where: { id: message.id },
        data: {
          status: attempts >= 5 ? "FAILED" : "PENDING",
          lastError: errorMessage.slice(0, 1000),
          nextAttemptAt: new Date(Date.now() + notificationRetryDelay(attempts)),
        },
      });
      failed += 1;
    }
  }

  return { processed: messages.length, sent, failed };
}
