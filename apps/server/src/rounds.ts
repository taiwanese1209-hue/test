import { randomUUID } from "node:crypto";
import {
  toPublicQuestion,
  type AnswerResponse,
  type RoundQuestionsResponse,
  type OptionId,
  type Question,
} from "@game/shared";
import type { Category } from "./categories.js";
import type { GenerateFn } from "./generator.js";

interface Slot {
  categoryId: string;
  /** 只給伺服器 log 用，永遠不會送到前端 */
  source: "example" | "live";
  /** false 代表正常情境題（legit），只在答題後告訴前端 */
  isScam: boolean;
  question?: Question;
  pending?: Promise<void>;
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
  /** 非 AI 生成的題目，抽到正常情境題的機率（該類別有 legit 題時才會抽） */
  legitRate?: number;
  now?: () => number;
  random?: () => number;
  log?: (msg: string) => void;
}

export class RoundError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

const OPTION_IDS: OptionId[] = ["A", "B", "C", "D"];

/** 打亂選項順序並依新順序重新標成 A、B、C、D，正解跟著對應，避免正解總是同一個位置 */
export function shuffleOptions(q: Question, random: () => number): Question {
  const shuffled = shuffle(q.options, random);
  const options = shuffled.map((o, i) => ({ id: OPTION_IDS[i]!, text: o.text }));
  const answerId = OPTION_IDS[shuffled.findIndex((o) => o.id === q.answerId)]!;
  return { ...q, options, answerId };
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
  const legitRate = opts.legitRate ?? 0.25;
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

    const pickExample = (c: Category) => shuffleOptions(c.examples[Math.floor(random() * c.examples.length)]!, random);
    const pickLegit = (c: Category) => shuffleOptions(c.legit[Math.floor(random() * c.legit.length)]!, random);
    const slots: Slot[] = chosen.map((c, i): Slot => {
      // AI 生成的那一題只生成詐騙題；正常情境題全部來自人工審核過的 legit/ 範例
      if (i === liveIndex) return { categoryId: c.id, source: "live", isScam: true };
      if (c.legit.length > 0 && random() < legitRate) {
        return { categoryId: c.id, source: "example", isScam: false, question: pickLegit(c) };
      }
      return { categoryId: c.id, source: "example", isScam: true, question: pickExample(c) };
    });

    const round: Round = { id: randomUUID(), createdAt: now(), slots };
    rounds.set(round.id, round);

    // 開局就在背景生成，輪到這一題時通常已經好了
    const live = slots[liveIndex]!;
    const category = byId.get(live.categoryId)!;
    const startedAt = now();
    live.pending = opts
      .generate(category)
      .then((q) => {
        live.question = shuffleOptions(q, random);
        log(`[round ${round.id}] 第 ${liveIndex + 1} 題即時生成完成（${category.id}，${now() - startedAt} ms）`);
      })
      .catch((err: Error) => {
        const fallback = spares[Math.floor(random() * spares.length)] ?? category;
        live.categoryId = fallback.id;
        live.source = "example";
        live.question = pickExample(fallback);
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

  /** 開局後要等滿固定時間，而且每一題都準備好了，才能出題 */
  function waitMsOf(round: Round): number {
    const waitMs = Math.max(0, round.createdAt + opts.delayMs - now());
    // 萬一時間到了生成還沒結束就繼續等（逾時後備援會補上）
    if (waitMs === 0 && round.slots.some((s) => !s.question)) return 1000;
    return waitMs;
  }

  function getSlot(round: Round, index: number): Slot {
    if (!Number.isInteger(index) || index < 0 || index >= round.slots.length) {
      throw new RoundError(400, "題號不正確");
    }
    if (index !== currentIndex(round)) throw new RoundError(409, "請依序作答");
    return round.slots[index]!;
  }

  /** 一次取得整局的 5 題。開局後不論題目來源，都要等滿同樣的時間才會回傳 */
  function getQuestions(roundId: string): RoundQuestionsResponse {
    const round = getRound(roundId);
    const waitMs = waitMsOf(round);
    if (waitMs > 0) return { status: "pending", waitMs, delayMs: opts.delayMs };
    return { status: "ready", questions: round.slots.map((s) => toPublicQuestion(s.question!)) };
  }

  function answer(roundId: string, index: number, optionId: OptionId): AnswerResponse {
    const round = getRound(roundId);
    const slot = getSlot(round, index);
    const q = slot.question;
    if (!q || waitMsOf(round) > 0) throw new RoundError(409, "題目尚未出現");
    if (!q.options.some((o) => o.id === optionId)) throw new RoundError(400, "沒有這個選項");
    slot.chosen = optionId;

    const answered = round.slots.filter((s) => s.chosen);
    const score = answered.filter((s) => s.chosen === s.question!.answerId).length;
    return {
      correct: optionId === q.answerId,
      isScam: slot.isScam,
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

  /** 測試用：查看每一題的來源與答案 */
  function inspect(roundId: string) {
    return getRound(roundId).slots.map((s) => ({
      categoryId: s.categoryId,
      source: s.source,
      isScam: s.isScam,
      question: s.question,
    }));
  }

  return { createRound, getQuestions, answer, settle, inspect };
}

export type RoundManager = ReturnType<typeof createRoundManager>;
