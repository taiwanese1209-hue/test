// 實測生成時間，用來校正 GENERATION_TIMEOUT_MS
// 用法：npm run gen:try -w @game/server -- [次數] [類別 id]
import { loadCategories } from "../src/categories.js";
import { config } from "../src/config.js";
import { generateQuestion } from "../src/generator.js";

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
