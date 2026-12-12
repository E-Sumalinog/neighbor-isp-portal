import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNotificationEmailHtml,
  buildNotificationDrafts,
  getNotificationSetupStatus,
  notificationRetryDelay,
} from "../src/lib/notifications";

test("renders readable billing email HTML and escapes message content", () => {
  const html = buildNotificationEmailHtml(
    "Payment reminder <preview>",
    "Invoice INV-001 & PHP 1,250.00\nPlease pay by the due date."
  );

  assert.match(html, /NEIGHBOR ISP/);
  assert.match(html, /Payment reminder &lt;preview&gt;/);
  assert.match(html, /Invoice INV-001 &amp; PHP 1,250\.00<br>Please pay/);
  assert.doesNotMatch(html, /Payment reminder <preview>/);
});

test("uses bounded exponential notification retry delays", () => {
  assert.equal(notificationRetryDelay(1), 60_000);
  assert.equal(notificationRetryDelay(3), 240_000);
  assert.equal(notificationRetryDelay(10), 900_000);
});

test("test mode routes only to configured static email and Telegram recipients", () => {
  const env = {
    NOTIFICATION_TEST_MODE: "true",
    NOTIFICATION_TEST_EMAIL: "owner@example.test",
    NOTIFICATION_TEST_TELEGRAM_CHAT_ID: "123456",
    TELEGRAM_BOT_TOKEN: "test-bot-token",
    EMAIL_SMTP_USER: "sender@example.test",
    EMAIL_SMTP_PASSWORD: "test-app-password",
  };
  const drafts = buildNotificationDrafts(
    {
      organizationId: "org-1",
      text: "Subscriber invoice notice",
      email: "subscriber@example.test",
      phone: "555-0100",
      telegramChatId: "999999",
    },
    env
  );

  assert.deepEqual(
    drafts.map(({ channel, recipient }) => ({ channel, recipient })),
    [
      { channel: "EMAIL", recipient: "owner@example.test" },
      { channel: "TELEGRAM", recipient: "123456" },
    ]
  );
  assert.ok(drafts.every(({ message }) => message.includes("TEST MODE")));
});

test("test mode queues nothing until a static destination and provider are ready", () => {
  const env = { NOTIFICATION_TEST_MODE: "true" };
  assert.deepEqual(
    buildNotificationDrafts(
      {
        organizationId: "org-1",
        text: "Subscriber notice",
        email: "subscriber@example.test",
        telegramChatId: "999999",
        phone: "555-0100",
      },
      env
    ),
    []
  );
  assert.deepEqual(getNotificationSetupStatus(env), {
    testMode: true,
    emailReady: false,
    emailMethod: null,
    telegramReady: false,
  });
});

test("normal mode continues to use each subscriber's configured channels", () => {
  const drafts = buildNotificationDrafts(
    {
      organizationId: "org-1",
      text: "Subscriber notice",
      email: "subscriber@example.test",
      telegramChatId: "999999",
      phone: "555-0100",
    },
    {
      TELEGRAM_BOT_TOKEN: "test-bot-token",
      EMAIL_WEBHOOK_URL: "https://email.example.test",
      SMS_WEBHOOK_URL: "https://sms.example.test",
      NOTIFICATION_WEBHOOK_URL: "https://notifications.example.test",
      NOTIFICATION_TEST_EMAIL: "owner@example.test",
      NOTIFICATION_TEST_TELEGRAM_CHAT_ID: "123456",
    }
  );

  assert.deepEqual(
    drafts.map(({ channel, recipient }) => ({ channel, recipient })),
    [
      { channel: "TELEGRAM", recipient: "999999" },
      { channel: "EMAIL", recipient: "subscriber@example.test" },
      { channel: "SMS", recipient: "555-0100" },
      { channel: "WEBHOOK", recipient: undefined },
    ]
  );
});
