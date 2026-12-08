import { describe, expect, it, vi } from "vitest";
import { emailAvailable, parseEmailList, sendEmail } from "@/lib/email";

const env = { RESEND_API_KEY: "re_test", EMAIL_FROM: "Receipts <receipts@church.org>" };

describe("report email", () => {
  it("parses and cleans address lists", () => {
    expect(parseEmailList("Finance@Church.org; pastor@church.org,  finance@church.org")).toEqual({ ok: true, list: ["finance@church.org", "pastor@church.org"] });
    expect(parseEmailList("")).toEqual({ ok: true, list: [] });
    expect(parseEmailList("finance at church")).toHaveProperty("error");
    expect(parseEmailList("a@b.co c@d.co e@f.co g@h.co i@j.co k@l.co")).toHaveProperty("error");
  });
  it("is only available with a key and a from address", () => {
    expect(emailAvailable({})).toBe(false);
    expect(emailAvailable({ RESEND_API_KEY: "x" })).toBe(false);
    expect(emailAvailable(env)).toBe(true);
  });
  it("sends the PDF as a base64 attachment to Resend", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "1" }), { status: 200 }));
    const r = await sendEmail({ to: ["finance@church.org"], cc: ["me@church.org"], replyTo: "me@church.org", subject: "S", text: "T", attachments: [{ filename: "r.pdf", content: new Uint8Array([37, 80, 68, 70]) }] }, f as unknown as typeof fetch, env);
    expect(r).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer re_test");
    const b = JSON.parse(init.body as string);
    expect(b).toMatchObject({ from: env.EMAIL_FROM, to: ["finance@church.org"], cc: ["me@church.org"], reply_to: "me@church.org" });
    expect(b.attachments[0]).toEqual({ filename: "r.pdf", content: "JVBERg==" });
  });
  it("reports a refusal or an outage without throwing", async () => {
    const refuse = vi.fn(async () => new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 }));
    expect(await sendEmail({ to: ["a@b.co"], subject: "s", text: "t" }, refuse as unknown as typeof fetch, env)).toEqual({ error: "The email service refused it: domain not verified." });
    const down = vi.fn(async () => { throw new Error("offline"); });
    expect(await sendEmail({ to: ["a@b.co"], subject: "s", text: "t" }, down as unknown as typeof fetch, env)).toHaveProperty("error");
    expect(await sendEmail({ to: ["a@b.co"], subject: "s", text: "t" }, down as unknown as typeof fetch, {})).toEqual({ error: "Email isn’t set up on the server yet." });
  });
});
