import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// 讀取專案最上層的 .env（不存在就略過；已經設定的環境變數優先）
export const envFile = path.resolve(here, "../../../.env");

/** 讀出 .env 的文字，處理 Windows 常見的 UTF-16 編碼與 BOM */
export function readEnvFile(): { text: string; bytes: number; encoding: string } | null {
  if (!fs.existsSync(envFile)) return null;
  const buf = fs.readFileSync(envFile);
  let encoding = "UTF-8";
  let text: string;
  if (buf[0] === 0xff && buf[1] === 0xfe) {
    encoding = "UTF-16 LE";
    text = buf.subarray(2).toString("utf16le");
  } else if (buf[0] === 0xfe && buf[1] === 0xff) {
    encoding = "UTF-16 BE";
    const swapped = Buffer.from(buf.subarray(2));
    swapped.swap16();
    text = swapped.toString("utf16le");
  } else {
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) encoding = "UTF-8（有 BOM）";
    text = buf.toString("utf8").replace(/^\uFEFF/, "");
  }
  return { text, bytes: buf.length, encoding };
}

const env = readEnvFile();
if (env) {
  for (const [key, value] of Object.entries(parseEnv(env.text))) {
    if (!process.env[key] && value) process.env[key] = value.trim();
  }
}
const num = (v: string | undefined, d: number) => (v ? Number(v) : d);

/** Haiku 生成一題的時間上限（同時也是 API 逾時）。超過就改用備援題。
 * 實測 20 次：p50 5.4 秒、最慢 6.4 秒，所以設 10 秒保留餘裕。 */
const generationTimeoutMs = num(process.env.GENERATION_TIMEOUT_MS, 10_000);

export const config = {
  port: num(process.env.PORT, 3000),
  model: process.env.GENERATION_MODEL ?? "claude-haiku-5-5",
  generationTimeoutMs,
  /** 每一題的固定等待時間 = 生成上限 + 1 秒。開發時可用 QUESTION_DELAY_MS 調短。 */
  questionDelayMs: num(process.env.QUESTION_DELAY_MS, generationTimeoutMs + 1_000),
  roundSize: 5,
  /** 非 AI 生成的題目抽到正常情境題的機率（0～1），測試時可設成 1 */
  legitRate: num(process.env.LEGIT_RATE, 0.25),
  /** 未作答的局保留多久（毫秒） */
  roundTtlMs: 60 * 60 * 1000,
  contentDir: process.env.CONTENT_DIR ?? path.resolve(here, "../../../content/categories"),
  webDistDir: path.resolve(here, "../../web/dist"),
  isProduction: process.env.NODE_ENV === "production",
  /** 同一個 IP 每 10 分鐘最多開幾局（銀行裡的民眾可能共用同一個 Wi-Fi 對外 IP，所以不要設太低） */
  roundLimitMax: num(process.env.ROUND_LIMIT_PER_10_MIN, 30),
  roundLimitWindowMs: 10 * 60 * 1000,
};
