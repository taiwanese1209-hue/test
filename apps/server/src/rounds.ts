import { randomUUID } from "node:crypto";
import {
  toPublicQuestion,
  type AnswerResponse,
  type NextQuestionResponse,
  type OptionId,
  type Question,
} from "@game/shared";
import type { Category } from "./categories.js";
import type { GenerateFn } from "./generator.js";

interface Slot {
  categoryId: string;
  /** 只給伺服器 log 用，永遠不會送到前端 */
  source: "example" | "live";
  question?: Question;
  pending?: Promise<void>;
  /** 玩家第一次要這一題的時間，等待時間從這裡起算 */
  requestedAt?: number;
  chosen?: OptionId;
}

interface Round {
  id: string;
  createdAt: number;
  slots: Slot[];
}

export interface RoundManagerOptions {
  categories: Category[];
  generate: GenerateFn;
  roundSize: number;
  delayMs: number;
  ttlMs: number;
  now?: () => number;
  random?: () => number;
  log?: (msg: string) => void;
}

export class RoundError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function createRoundManager(opts: RoundManagerOptions) {
  const now = opts.now ?? Date.now;
  const random = opts.random ?? Math.random;
  const log = opts.log ?? (() => {});
  const rounds = new Map<string, Round>();
  const byId = new Map(opts.categories.map((c) => [c.id, c]));

  if (opts.categories.length < opts.roundSize) {
    throw new Error(`類別數量（${opts.categories.length}）少於一局的題數（${opts.roundSize}）`);
  }

  function cleanup() {
    const t = now();
    for (const [id, r] of rounds) if (t - r.createdAt > opts.ttlMs) rounds.delete(id);
  }

  function createRound(): { roundId: string; total: number } {
    cleanup();
    const picked = shuffle(opts.categories, random);
    const chosen = picked.slice(0, opts.roundSize);
    // 備援用：這局沒抽到的類別（類別不夠時，退而求其次用這局的範例題）
    const spares = picked.slice(opts.roundSize);
    const liveIndex = Math.floor(random() * opts.roundSize);

    const slots: Slot[] = chosen.map((c, i) =>
      i === liveIndex ? { categoryId: c.id, source: "live" } : { categoryId: c.id, source: "example", question: c.example },
    );

    const round: Round = { id: randomUUID(), createdAt: now(), slots };
    rounds.set(round.id, round);

    // 開局就在背景生成，輪到這一題時通常已經好了
    const live = slots[liveIndex]!;
    const category = byId.get(live.categoryId)!;
    const startedAt = now();
    live.pending = opts
      .generate(category)
      .then((q) => {
        live.question = q;
        log(`[round ${round.id}] 第 ${liveIndex + 1} 題即時生成完成（${category.id}，${now() - startedAt} ms）`);
      })
      .catch((err: Error) => {
        const fallback = spares[Math.floor(random() * spares.length)] ?? category;
        live.categoryId = fallback.id;
        live.source = "example";
        live.question = fallback.example;
        log(`[round ${round.id}] 第 ${liveIndex + 1} 題生成失敗，改用 ${fallback.id} 的範例題：${err.message}`);
      })
      .finally(() => {
        live.pending = undefined;
      });

    return { roundId: round.id, total: slots.length };
  }

  function getRound(roundId: string): Round {
    const round = rounds.get(roundId);
    if (!round) throw new RoundError(404, "找不到這一局，可能已過期");
    return round;
  }

  /** 目前輪到第幾題 = 已作答的題數 */
  function currentIndex(round: Round) {
    return round.slots.filter((s) => s.chosen).length;
  }

  function getSlot(round: Round, index: number): Slot {
    if (!Number.isInteger(index) || index < 0 || index >= round.slots.length) {
      throw new RoundError(400, "題號不正確");
    }
    if (index !== currentIndex(round)) throw new RoundError(409, "請依序作答");
    return round.slots[index]!;
  }

  function nextQuestion(roundId: string, index: number): NextQuestionResponse {
    const round = getRound(roundId);
    const slot = getSlot(round, index);
    slot.requestedAt ??= now();
    const waitMs = Math.max(0, slot.requestedAt + opts.delayMs - now());
    // 不論來源，都要等滿固定時間；萬一生成還沒好就繼續等（備援會在逾時後補上）
    if (waitMs > 0 || !slot.question) {
      return { status: "pending", waitMs: Math.max(waitMs, 1000), delayMs: opts.delayMs };
    }
    return { status: "ready", index, total: round.slots.length, question: toPublicQuestion(slot.question) };
  }

  function answer(roundId: string, index: number, optionId: OptionId): AnswerResponse {
    const round = getRound(roundId);
    const slot = getSlot(round, index);
    const q = slot.question;
    if (!q || slot.requestedAt === undefined || now() < slot.requestedAt + opts.delayMs) {
      throw new RoundError(409, "題目尚未出現");
    }
    if (!q.options.some((o) => o.id === optionId)) throw new RoundError(400, "沒有這個選項");
    slot.chosen = optionId;

    const answered = round.slots.filter((s) => s.chosen);
    const score = answered.filter((s) => s.chosen === s.question!.answerId).length;
    return {
      correct: optionId === q.answerId,
      answerId: q.answerId,
      explanation: q.explanation,
      redFlags: q.redFlags,
      score,
      answered: answered.length,
      total: round.slots.length,
    };
  }

  /** 測試用：等目前所有背景生成結束 */
  async function settle(roundId: string) {
    await Promise.all(getRound(roundId).slots.map((s) => s.pending));
  }

  /** 測試用：查看每一題的來源 */
  function inspect(roundId: string) {
    return getRound(roundId).slots.map((s) => ({ categoryId: s.categoryId, source: s.source }));
  }

  return { createRound, nextQuestion, answer, settle, inspect };
}

export type RoundManager = ReturnType<typeof createRoundManager>;
