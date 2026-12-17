import { describe, expect, it } from "vitest";
import { unsubToken, verifyUnsubToken } from "@/lib/auth";
import { headersDeDescadastro } from "@/lib/alerts";

process.env.SESSION_SECRET ??= "x".repeat(40);

describe("one-click unsubscribe", () => {
  it("token is per user and verifies only for that user", () => {
    const t = unsubToken(7);
    expect(verifyUnsubToken(7, t)).toBe(true);
    expect(verifyUnsubToken(8, t)).toBe(false);
    expect(verifyUnsubToken(7, "")).toBe(false);
  });
  it("headers follow RFC 8058", () => {
    const h = headersDeDescadastro("https://vencedital.com.br", 7);
    expect(h["List-Unsubscribe"]).toBe(`<https://vencedital.com.br/api/descadastrar?u=7&t=${unsubToken(7)}>`);
    expect(h["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });
});
