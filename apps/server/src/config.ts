import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// 讀取專案最上層的 .env（不存在就略過；已經設定的環境變數優先）
export const envFile = path.resolve(here, "../../../.env");
if (fs.existsSync(envFile)) {
  // 去掉 Windows 編輯器可能加在開頭的 BOM，否則第一行的變數名稱會讀錯
  const text = fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "");
  for (const [key, value] of Object.entries(parseEnv(text))) {
    if (!process.env[key] && value) process.env[key] = value.trim();
  }
}
const num = (v: string | undefined, d: number) => (v ? Number(v) : d);

/** Haiku 生成一題的時間上限（同時也是 API 逾時）。超過就改用備援題。 */
const generationTimeoutMs = num(process.env.GENERATION_TIMEOUT_MS, 25_000);

export const config = {
  port: num(process.env.PORT, 3000),
  model: process.env.GENERATION_MODEL ?? "claude-haiku-5-5",
  generationTimeoutMs,
  /** 每一題的固定等待時間 = 生成上限 + 1 秒。開發時可用 QUESTION_DELAY_MS 調短。 */
  questionDelayMs: num(process.env.QUESTION_DELAY_MS, generationTimeoutMs + 1_000),
  roundSize: 5,
  /** 未作答的局保留多久（毫秒） */
  roundTtlMs: 60 * 60 * 1000,
  contentDir: process.env.CONTENT_DIR ?? path.resolve(here, "../../../content/categories"),
  webDistDir: path.resolve(here, "../../web/dist"),
  isProduction: process.env.NODE_ENV === "production",
};
