import fs from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import rateLimit from "@fastify/rate-limit";
import { OptionIdSchema } from "@game/shared";
import { RoundError, type RoundManager } from "./rounds.js";

export interface AppOptions {
  webDistDir?: string;
  logger?: boolean;
  /** 部署在 Render 等平台的反向代理後面時要開，才能取得玩家真正的 IP */
  trustProxy?: boolean;
  /** 同一個 IP 在 roundLimitWindowMs 內最多能開幾局 */
  roundLimitMax?: number;
  roundLimitWindowMs?: number;
}

export async function buildApp(rounds: RoundManager, opts: AppOptions = {}) {
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: opts.trustProxy ?? false });

  // 每開一局就會呼叫一次 Claude，所以限制同一個 IP 開局的頻率，避免被惡意刷用量
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_req, ctx) =>
      Object.assign(new Error(`玩得太頻繁了，請 ${Math.ceil(ctx.ttl / 1000)} 秒後再試`), { statusCode: 429 }),
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    if (err instanceof RoundError) return reply.status(err.statusCode).send({ error: err.message });
    if (err.statusCode === 429) return reply.status(429).send({ error: err.message });
    app.log.error(err);
    return reply.status(500).send({ error: "伺服器發生錯誤" });
  });

  app.get("/api/health", async () => ({ ok: true }));

  app.post(
    "/api/rounds",
    {
      config: {
        rateLimit: { max: opts.roundLimitMax ?? 30, timeWindow: opts.roundLimitWindowMs ?? 10 * 60 * 1000 },
      },
    },
    async () => rounds.createRound(),
  );

  app.get<{ Params: { roundId: string } }>("/api/rounds/:roundId/questions", async (req) =>
    rounds.getQuestions(req.params.roundId),
  );

  app.post<{ Params: { roundId: string; index: string }; Body: { optionId?: unknown } }>(
    "/api/rounds/:roundId/questions/:index/answer",
    async (req) => {
      const optionId = OptionIdSchema.safeParse(req.body?.optionId);
      if (!optionId.success) throw new RoundError(400, "沒有這個選項");
      return rounds.answer(req.params.roundId, Number(req.params.index), optionId.data);
    },
  );

  // 正式環境：同一個伺服器提供前端頁面
  if (opts.webDistDir && fs.existsSync(opts.webDistDir)) {
    // index.html 每次都要向伺服器確認是否有新版；assets 檔名帶有內容雜湊，可以長期快取
    const setCache = (reply: { header: (k: string, v: string) => unknown }, filePath: string) => {
      reply.header(
        "Cache-Control",
        filePath.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
      );
    };
    app.register(fastifyStatic, { root: opts.webDistDir, cacheControl: false, setHeaders: setCache });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) return reply.status(404).send({ error: "Not found" });
      reply.header("Cache-Control", "no-cache");
      return reply.sendFile("index.html", path.resolve(opts.webDistDir!));
    });
  }

  return app;
}
