import { PASSWORD_RESET_TOKEN_TTL_SECONDS } from "@/lib/password-reset";
import { isMailerConfigured, sendMail } from "@/server/services/mailer";

export type PasswordResetEmailPayload = {
  user: { id: string; email: string; name: string };
  url: string;
  token: string;
};

const outbox = new Map<string, PasswordResetEmailPayload>();

/**
 * Capture mode exposes reset tokens over HTTP for the e2e tests, so it only
 * works on localhost: on a public site it would allow account takeover.
 */
export function isPasswordResetCaptureEnabled() {
  if (process.env.PASSWORD_RESET_EMAIL_CAPTURE !== "true") {
    return false;
  }
  const baseURL = process.env.BETTER_AUTH_URL;
  return (
    baseURL !== undefined &&
    URL.canParse(baseURL) &&
    new URL(baseURL).hostname === "localhost"
  );
}

export function capturePasswordResetEmail(payload: PasswordResetEmailPayload) {
  outbox.set(payload.user.email.toLowerCase(), payload);
}

export function getPasswordResetEmailForAddress(email: string) {
  return outbox.get(email.toLowerCase()) ?? null;
}

export function clearPasswordResetEmails() {
  outbox.clear();
}

export async function sendPasswordResetEmail(payload: PasswordResetEmailPayload) {
  if (isPasswordResetCaptureEnabled()) {
    capturePasswordResetEmail(payload);
    return;
  }

  if (!isMailerConfigured() && process.env.NODE_ENV !== "production") {
    console.info(
      `[password-reset] Reset link for ${payload.user.email}: ${payload.url}`,
    );
    return;
  }

  const minutes = PASSWORD_RESET_TOKEN_TTL_SECONDS / 60;
  await sendMail({
    to: payload.user.email,
    subject: "Reset your Code Journal password",
    text: [
      "Someone asked to reset the password of your Code Journal account.",
      `Open this link within ${minutes} minutes to choose a new one:`,
      payload.url,
      "If this wasn't you, ignore this email. Your password stays the same.",
    ].join("\n\n"),
  });
}
