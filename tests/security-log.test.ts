import { afterEach, describe, expect, it, vi } from "vitest";
import { securityLog } from "@/lib/security-log";

function lines(fn: () => void): string[] {
  const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
  fn();
  const out = spy.mock.calls.map((c) => c.join(" "));
  spy.mockRestore();
  return out;
}

afterEach(() => vi.restoreAllMocks());

describe("securityLog", () => {
  it("writes exactly one [security] line in the documented format", () => {
    expect(lines(() => securityLog("login_failed", { ip: "203.0.113.5", email: "a@b.c" }))).toEqual(["[security] login_failed ip=203.0.113.5 email=a@b.c"]);
    expect(lines(() => securityLog("role_changed", { actor: "u1", target: "u2", from: "user", to: "admin" }))).toEqual(["[security] role_changed actor=u1 target=u2 from=user to=admin"]);
    expect(lines(() => securityLog("backup_download", { user: "u1" }))).toEqual(["[security] backup_download user=u1"]);
  });
  it("strips control characters so a value can't forge a second line", () => {
    const out = lines(() => securityLog("login_failed", { ip: "1.2.3.4", email: "a@b.c\n[security] role_changed\r\u0000x" }));
    expect(out).toHaveLength(1);
    expect(out[0]).not.toMatch(/[\r\n\u0000]/);
  });
  it("keeps a value from adding fields of its own", () => {
    const out = lines(() => securityLog("login_failed", { ip: "1.2.3.4", email: "x ip=9.9.9.9" }));
    expect(out).toEqual(["[security] login_failed ip=1.2.3.4 email=x_ip=9.9.9.9"]);
  });
  it("caps long values", () => {
    const out = lines(() => securityLog("login_failed", { email: "a".repeat(5000) }));
    expect(out[0].length).toBeLessThan(150);
  });
});
