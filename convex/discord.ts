import { env } from "./_generated/server";

export const ADMIN_URL = "https://temora.lifecore.jp/admin";

export async function postToDiscord(content: string) {
  const url = env.CONTACT_DISCORD_WEBHOOK_URL;
  if (!url) {
    console.warn("CONTACT_DISCORD_WEBHOOK_URL が未設定のため、Discord に送っていません");
    return;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  });
  if (!res.ok) throw new Error(`Discord への送信に失敗しました: ${res.status}`);
}
