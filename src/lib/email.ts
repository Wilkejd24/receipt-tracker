/** Sending email through Resend (https://resend.com). Set RESEND_API_KEY and EMAIL_FROM on the server. */

export interface Attachment { filename: string; content: Uint8Array }
export interface Mail { to: string[]; cc?: string[]; replyTo?: string; subject: string; text: string; attachments?: Attachment[] }

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const MAX_RECIPIENTS = 5;

export function emailAvailable(env: Record<string, string | undefined> = process.env): boolean {
  return !!env.RESEND_API_KEY && !!env.EMAIL_FROM;
}

/** "a@x.org, b@y.org" -> list. Accepts commas, semicolons, spaces or new lines between addresses. */
export function parseEmailList(input: string): { ok: true; list: string[] } | { error: string } {
  const list = [...new Set(input.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
  const bad = list.find((x) => !EMAIL.test(x));
  if (bad) return { error: `“${bad}” doesn’t look like an email address.` };
  if (list.length > MAX_RECIPIENTS) return { error: `Up to ${MAX_RECIPIENTS} addresses.` };
  return { ok: true, list };
}

const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");

export async function sendEmail(m: Mail, f: typeof fetch = fetch, env: Record<string, string | undefined> = process.env): Promise<{ ok: true } | { error: string }> {
  if (!emailAvailable(env)) return { error: "Email isn’t set up on the server yet." };
  try {
    const res = await f(env.RESEND_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.EMAIL_FROM, to: m.to, cc: m.cc?.length ? m.cc : undefined, reply_to: m.replyTo, subject: m.subject, text: m.text,
        attachments: m.attachments?.map((a) => ({ filename: a.filename, content: b64(a.content) })),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) return { ok: true };
    const d = (await res.json().catch(() => ({}))) as { message?: string };
    return { error: `The email service refused it${d.message ? `: ${d.message}` : ""}.` };
  } catch {
    return { error: "Couldn’t reach the email service. Try again in a minute." };
  }
}
