import { createServer, type AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/test/password-reset/latest/route";
import {
  clearPasswordResetEmails,
  getPasswordResetEmailForAddress,
  sendPasswordResetEmail,
} from "@/server/services/password-reset-email";

const payload = {
  user: { id: "u1", email: "User@Example.com", name: "User" },
  url: "http://localhost:3000/reset-password/tok?callbackURL=%2Freset-password",
  token: "tok",
};

/** Minimal SMTP server that records what the client sends. */
async function startSmtpServer({ startTls = false } = {}) {
  const received: string[] = [];
  const server = createServer((socket) => {
    let inData = false;
    socket.write("220 test ESMTP\r\n");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      received.push(text);
      if (inData) {
        if (text.endsWith("\r\n.\r\n")) {
          inData = false;
          socket.write("250 queued\r\n");
        }
      } else if (text.startsWith("EHLO")) {
        socket.write(startTls ? "250-test\r\n250 STARTTLS\r\n" : "250 test\r\n");
      } else if (text.startsWith("DATA")) {
        inData = true;
        socket.write("354 go\r\n");
      } else if (text.startsWith("QUIT")) {
        socket.end("221 bye\r\n");
      } else {
        socket.write(/^(MAIL|RCPT)/.test(text) ? "250 ok\r\n" : "502 no\r\n");
      }
    });
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: String((server.address() as AddressInfo).port),
    transcript: () => received.join(""),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

describe("password reset email", () => {
  beforeEach(() => {
    vi.stubEnv("PASSWORD_RESET_EMAIL_CAPTURE", "");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_FROM", "Code Journal <noreply@example.com>");
  });

  afterEach(() => {
    clearPasswordResetEmails();
    vi.unstubAllEnvs();
  });

  it("stores reset messages when capture mode is enabled", async () => {
    vi.stubEnv("PASSWORD_RESET_EMAIL_CAPTURE", "true");

    await sendPasswordResetEmail(payload);

    const captured = getPasswordResetEmailForAddress("user@example.com");
    expect(captured?.token).toBe("tok");
    expect(captured?.url).toContain("/reset-password/tok");
  });

  it("sends the reset link over SMTP", async () => {
    const smtp = await startSmtpServer({ startTls: true });
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", smtp.port);

    await sendPasswordResetEmail(payload);
    await smtp.close();

    const transcript = smtp.transcript();
    expect(transcript).toContain("MAIL FROM:<noreply@example.com>");
    expect(transcript.toLowerCase()).toContain("rcpt to:<user@example.com>");
    const body = transcript.replace(/=\r\n/g, "").replace(/=3D/g, "=");
    expect(body).toContain(payload.url);
  });

  it("refuses to send credentials without TLS", async () => {
    const smtp = await startSmtpServer();
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", smtp.port);
    vi.stubEnv("SMTP_USER", "user");
    vi.stubEnv("SMTP_PASSWORD", "secret");

    await expect(sendPasswordResetEmail(payload)).rejects.toThrow();
    await smtp.close();

    expect(smtp.transcript()).not.toContain("AUTH");
  });

  it("never captures or exposes tokens on a public site", async () => {
    vi.stubEnv("PASSWORD_RESET_EMAIL_CAPTURE", "true");
    await sendPasswordResetEmail(payload);
    vi.stubEnv("BETTER_AUTH_URL", "https://journal.example.com");

    const response = await GET(
      new Request("https://journal.example.com/?email=user@example.com"),
    );
    expect(response.status).toBe(404);

    clearPasswordResetEmails();
    vi.stubEnv("NODE_ENV", "production");
    await expect(sendPasswordResetEmail(payload)).rejects.toThrow("SMTP_HOST");
    expect(getPasswordResetEmailForAddress("user@example.com")).toBeNull();
  });
});
