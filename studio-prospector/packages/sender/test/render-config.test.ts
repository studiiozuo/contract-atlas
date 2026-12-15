import { describe, expect, it } from "vitest";
import { readMailConfig } from "../src/config.js";
import { identityProblems, renderMessage } from "../src/render.js";
import { signToken, unsubscribeUrl, verifyToken } from "../src/unsubscribe.js";
import { BODY } from "./helpers.js";

const ID = { studioName: "Frame Studio", senderName: "Sam Lee", senderEmail: "sam@framestudio.com", postalAddress: "12 Real Rd, Austin, TX", portfolioUrl: "https://framestudio.com/work" };
const URL_ = "https://unsub.framestudio.com/u/abc";

describe("renderMessage", () => {
  it("fills every placeholder and keeps the compliance footer", () => {
    const r = renderMessage({ type: "initial", subject: "An idea for {{studioName}}", body: BODY }, ID, URL_);
    expect(r.problems).toEqual([]);
    expect(r.subject).toBe("An idea for Frame Studio");
    expect(r.text).toContain("Sam Lee, Frame Studio\n12 Real Rd, Austin, TX\n");
    expect(r.text).toContain(`use ${URL_}`);
    expect(r.text).toContain("https://framestudio.com/work");
    expect(r.text).not.toMatch(/\{\{/);
  });

  it("refuses the seed's placeholder identity", () => {
    const seed = { studioName: "[STUDIO NAME]", senderName: "Your Name", senderEmail: "you@yourstudio.com", postalAddress: "123 Example St, City", portfolioUrl: "https://your-portfolio.example" };
    expect(identityProblems(seed)).toHaveLength(5);
    expect(renderMessage({ type: "initial", subject: "x", body: BODY }, seed, URL_).problems.length).toBeGreaterThan(0);
  });

  it("refuses bodies missing the footer or with unknown placeholders", () => {
    const noFooter = renderMessage({ type: "followup1", subject: "Re", body: "Hi {{senderName}}" }, ID, URL_);
    expect(noFooter.problems.join()).toMatch(/postalAddress/);
    const unknown = renderMessage({ type: "followup1", subject: "Hi {{firstName}}", body: BODY }, ID, URL_);
    expect(unknown.problems.join()).toMatch(/Unknown placeholders: \{\{firstName\}\}/);
  });

  it("strips line breaks from the subject (no header injection)", () => {
    const r = renderMessage({ type: "followup1", subject: "Hi\r\nBcc: x@y.com", body: BODY }, ID, URL_);
    expect(r.subject).toBe("Hi Bcc: x@y.com");
  });
});

describe("unsubscribe tokens", () => {
  const secret = "0123456789abcdef0123";
  it("round-trips and rejects tampering", () => {
    const t = signToken(secret, "cmabc123def456ghi789");
    expect(verifyToken(secret, t)).toBe("cmabc123def456ghi789");
    expect(verifyToken(secret, t.replace("cmabc", "cmabd"))).toBeNull();
    expect(verifyToken("another-secret-0000000", t)).toBeNull();
    expect(verifyToken(secret, "garbage")).toBeNull();
  });
  it("falls back to a mailto: link without a public URL", () => {
    expect(unsubscribeUrl({ publicBaseUrl: null, secret: null, senderEmail: "sam@framestudio.com" }, "x")).toBe("mailto:sam@framestudio.com?subject=unsubscribe");
    expect(unsubscribeUrl({ publicBaseUrl: "https://u.co", secret, senderEmail: "s@f.com" }, "cmabc123def456ghi789")).toMatch(/^https:\/\/u\.co\/u\/cmabc123def456ghi789\./);
  });
});

describe("readMailConfig", () => {
  it("reads SMTP and defaults the inbox login to the SMTP one", () => {
    const c = readMailConfig({ SMTP_HOST: "smtp.x.com", SMTP_USER: "me", SMTP_PASS: "pw", IMAP_HOST: "imap.x.com" });
    expect(c.transport).toMatchObject({ kind: "smtp", port: 587, secure: false });
    expect(c.inbox).toMatchObject({ kind: "password", user: "me", pass: "pw", port: 993, secure: true });
    expect(c.problems).toEqual([]);
    expect(c.publicBaseUrl).toBeNull();
  });
  it("reports what's missing", () => {
    const c = readMailConfig({ SMTP_HOST: "smtp.x.com" });
    expect(c.transport).toBeNull();
    expect(c.problems.join()).toMatch(/SMTP needs/);
    expect(c.problems.join()).toMatch(/IMAP_HOST/);
  });
  it("rejects a localhost unsubscribe URL and requires a secret with a public one", () => {
    expect(readMailConfig({ PUBLIC_BASE_URL: "http://localhost:3000" }).problems.join()).toMatch(/isn't reachable/);
    expect(readMailConfig({ PUBLIC_BASE_URL: "https://u.studio.com" }).problems.join()).toMatch(/UNSUBSCRIBE_SECRET/);
  });
  it("uses Gmail for both sending and the inbox", () => {
    const c = readMailConfig({ MAIL_TRANSPORT: "gmail", GMAIL_USER: "a@b.com", GMAIL_CLIENT_ID: "i", GMAIL_CLIENT_SECRET: "s", GMAIL_REFRESH_TOKEN: "r" });
    expect(c.transport?.kind).toBe("gmail");
    expect(c.inbox?.kind).toBe("gmail");
  });
});
