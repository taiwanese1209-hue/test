import { buildApp } from "./app.js";
import { loadCategories } from "./categories.js";
import { config } from "./config.js";
import { generateQuestion } from "./generator.js";
import { createRoundManager } from "./rounds.js";

const categories = await loadCategories(config.contentDir);
const rounds = createRoundManager({
  categories,
  generate: generateQuestion,
  roundSize: config.roundSize,
  delayMs: config.questionDelayMs,
  ttlMs: config.roundTtlMs,
  legitRate: config.legitRate,
  log: (msg) => console.log(msg),
});

const app = await buildApp(rounds, {
  webDistDir: config.isProduction ? config.webDistDir : undefined,
  trustProxy: config.isProduction,
  roundLimitMax: config.roundLimitMax,
  roundLimitWindowMs: config.roundLimitWindowMs,
});
await app.listen({ port: config.port, host: "0.0.0.0" });
console.log(
  `伺服器啟動：http://localhost:${config.port}（${categories.length} 個類別，模型 ${config.model}，每題等待 ${config.questionDelayMs} ms）`,
);
