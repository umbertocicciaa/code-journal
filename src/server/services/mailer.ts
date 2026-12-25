import { createTransport } from "nodemailer";

export function isMailerConfigured() {
  return Boolean(process.env.SMTP_HOST);
}

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
}) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) {
    throw new Error("SMTP_HOST and SMTP_FROM must be set to send email");
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const secure = port === 465;

  const transport = createTransport({
    host,
    port,
    secure,
    // Never send credentials in clear text. Without credentials this is the
    // mail container on the private Compose network, which has no valid
    // certificate to verify.
    ...(user
      ? {
          auth: { user, pass: process.env.SMTP_PASSWORD ?? "" },
          requireTLS: !secure,
        }
      : { ignoreTLS: true }),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  await transport.sendMail({ from, ...message });
}
