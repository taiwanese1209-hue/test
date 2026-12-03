import fs from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { OptionIdSchema } from "@game/shared";
import { RoundError, type RoundManager } from "./rounds.js";

export function buildApp(rounds: RoundManager, opts: { webDistDir?: string; logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof RoundError) return reply.status(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.status(500).send({ error: "伺服器發生錯誤" });
  });

  app.get("/api/health", async () => ({ ok: true }));

  app.post("/api/rounds", async () => rounds.createRound());

  app.get<{ Params: { roundId: string; index: string } }>("/api/rounds/:roundId/questions/:index", async (req) =>
    rounds.nextQuestion(req.params.roundId, Number(req.params.index)),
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
    app.register(fastifyStatic, { root: opts.webDistDir });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) return reply.status(404).send({ error: "Not found" });
      return reply.sendFile("index.html", path.resolve(opts.webDistDir!));
    });
  }

  return app;
}
