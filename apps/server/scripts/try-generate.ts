// 實測生成時間，用來校正 GENERATION_TIMEOUT_MS
// 用法：npm run gen:try -w @game/server -- [次數] [類別 id]
import { loadCategories } from "../src/categories.js";
import { config, envFile, readEnvFile } from "../src/config.js";
import { generateQuestion } from "../src/generator.js";

// 先檢查 .env 與金鑰（只顯示開頭，不會印出完整金鑰）
const key = process.env.ANTHROPIC_API_KEY ?? "";
const env = readEnvFile();
if (!env) {
  console.log(`.env：找不到（${envFile}）`);
} else {
  console.log(`.env：找到（${envFile}），${env.bytes} 位元組，編碼 ${env.encoding}`);
  if (env.bytes === 0) console.log("  ⚠️ 檔案是空的：在 VS Code 裡按 Ctrl+S 存檔了嗎？");
  const lines = env.text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#"));
  console.log(`  有內容的行（只顯示等號前的名稱）：`);
  for (const l of lines) {
    const eq = l.indexOf("=");
    if (eq === -1) {
      const hint = l.includes("：") ? "（用了全形冒號「：」，請改成半形等號 =）" : l.startsWith("sk-ant-") ? "（這行是金鑰本身，要接在 ANTHROPIC_API_KEY= 的同一行後面）" : "（沒有等號 =）";
      console.log(`    - ${l.slice(0, 10)}…${hint}`);
    } else {
      const name = l.slice(0, eq).trim();
      const hasValue = l.slice(eq + 1).trim().length > 0;
      console.log(`    - ${name}=${hasValue ? "（有值）" : "（⚠️ 等號後面是空的）"}`);
    }
  }
}
console.log(
  `ANTHROPIC_API_KEY：${key ? `已讀到，長度 ${key.length}，開頭 ${key.slice(0, 7)}…${key.startsWith("sk-ant-") ? "" : "（⚠️ 應該以 sk-ant- 開頭）"}` : "沒有讀到"}\n`,
);

const runs = Number(process.argv[2] ?? 1);
const onlyId = process.argv[3];
const categories = (await loadCategories(config.contentDir)).filter((c) => !onlyId || c.id === onlyId);
if (!categories.length) throw new Error(`找不到類別 ${onlyId}`);

const times: number[] = [];
let failures = 0;
for (let i = 0; i < runs; i++) {
  const category = categories[i % categories.length]!;
  const start = Date.now();
  try {
    const q = await generateQuestion(category);
    const ms = Date.now() - start;
    times.push(ms);
    console.log(`#${i + 1} ${category.id} ${ms} ms`);
    if (runs === 1) console.log(JSON.stringify(q, null, 2));
  } catch (err) {
    failures++;
    console.log(`#${i + 1} ${category.id} 失敗（${Date.now() - start} ms）：${(err as Error).message}`);
  }
}
if (times.length) {
  times.sort((a, b) => a - b);
  const pct = (p: number) => times[Math.min(times.length - 1, Math.ceil((p / 100) * times.length) - 1)]!;
  console.log(`\n成功 ${times.length}／失敗 ${failures}｜p50 ${pct(50)} ms｜p95 ${pct(95)} ms｜最慢 ${times.at(-1)} ms`);
  console.log(`目前設定：GENERATION_TIMEOUT_MS=${config.generationTimeoutMs}`);
}
