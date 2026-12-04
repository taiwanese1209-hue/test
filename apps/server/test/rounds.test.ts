import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Question } from "@game/shared";
import { loadCategories } from "../src/categories.js";
import { createRoundManager, shuffleOptions } from "../src/rounds.js";

const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../content/categories");
const categories = await loadCategories(contentDir);
const DELAY = 26_000;

function setup(generate: (c: (typeof categories)[number]) => Promise<Question>) {
  let t = 1_000_000;
  const clock = { advance: (ms: number) => (t += ms) };
  const rounds = createRoundManager({
    categories,
    generate,
    roundSize: 5,
    delayMs: DELAY,
    ttlMs: 3_600_000,
    now: () => t,
  });
  return { rounds, clock };
}

const liveQuestion = (c: (typeof categories)[number]): Question => ({ ...c.examples[0]!, intro: "AI 生成的新情境" });

describe("一局的組成", () => {
  it("5 題來自 5 個不同類別，其中正好 1 題是即時生成", async () => {
    for (let i = 0; i < 20; i++) {
      const { rounds } = setup(async (c) => liveQuestion(c));
      const { roundId, total } = rounds.createRound();
      await rounds.settle(roundId);
      const slots = rounds.inspect(roundId);
      expect(total).toBe(5);
      expect(new Set(slots.map((s) => s.categoryId)).size).toBe(5);
      expect(slots.filter((s) => s.source === "live")).toHaveLength(1);
    }
  });

  it("即時生成那題的位置會變動", async () => {
    const positions = new Set<number>();
    for (let i = 0; i < 50; i++) {
      const { rounds } = setup(async (c) => liveQuestion(c));
      const { roundId } = rounds.createRound();
      positions.add(rounds.inspect(roundId).findIndex((s) => s.source === "live"));
    }
    expect(positions.size).toBeGreaterThan(1);
  });

  it("生成失敗時，改用這局沒抽到的類別的範例題", async () => {
    const { rounds } = setup(async () => {
      throw new Error("timeout");
    });
    const { roundId } = rounds.createRound();
    await rounds.settle(roundId);
    const slots = rounds.inspect(roundId);
    expect(slots.every((s) => s.source === "example")).toBe(true);
    expect(new Set(slots.map((s) => s.categoryId)).size).toBe(5);
  });
});

describe("多個範例題", () => {
  it("同一個類別有多題範例時，會隨機抽出不同的範例", async () => {
    // 讓每個類別都有 3 題範例，用 intro 區分
    const multi = categories.map((c) => ({
      ...c,
      examples: [1, 2, 3].map((n) => ({ ...c.examples[0]!, intro: `範例 ${n}` })),
    }));
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const rounds = createRoundManager({
        categories: multi,
        generate: async () => {
          throw new Error("不生成");
        },
        roundSize: 5,
        delayMs: 0,
        ttlMs: 3_600_000,
      });
      const { roundId } = rounds.createRound();
      await rounds.settle(roundId);
      for (const s of rounds.inspect(roundId)) seen.add(s.question!.intro);
    }
    expect(seen).toEqual(new Set(["範例 1", "範例 2", "範例 3"]));
  });
});

describe("出題與作答", () => {
  it("開局後只等一次固定時間，之後一次拿到 5 題，且不含答案", async () => {
    const { rounds, clock } = setup(async (c) => liveQuestion(c));
    const { roundId } = rounds.createRound();
    await rounds.settle(roundId);

    expect(rounds.getQuestions(roundId)).toMatchObject({ status: "pending", waitMs: DELAY, delayMs: DELAY });
    clock.advance(DELAY - 1);
    expect(rounds.getQuestions(roundId).status).toBe("pending");
    clock.advance(1);
    const ready = rounds.getQuestions(roundId);
    expect(ready.status).toBe("ready");
    if (ready.status !== "ready") return;
    expect(ready.questions).toHaveLength(5);
    for (const q of ready.questions) {
      expect(q).not.toHaveProperty("answerId");
      expect(q).not.toHaveProperty("explanation");
      expect(q).not.toHaveProperty("redFlags");
    }
  });

  it("生成太慢時，即使時間到了也繼續等", async () => {
    let resolve!: () => void;
    const { rounds, clock } = setup((c) => new Promise((r) => (resolve = () => r(liveQuestion(c)))));
    const { roundId } = rounds.createRound();
    clock.advance(DELAY);
    expect(rounds.getQuestions(roundId).status).toBe("pending");
    expect(() => rounds.answer(roundId, 0, "A")).toThrow("題目尚未出現");
    resolve();
    await rounds.settle(roundId);
    expect(rounds.getQuestions(roundId).status).toBe("ready");
  });

  it("答完 5 題後計分正確，且必須依序作答", async () => {
    const { rounds, clock } = setup(async (c) => liveQuestion(c));
    const { roundId } = rounds.createRound();
    await rounds.settle(roundId);
    expect(() => rounds.answer(roundId, 0, "A")).toThrow("題目尚未出現");
    clock.advance(DELAY);
    expect(() => rounds.answer(roundId, 1, "A")).toThrow("請依序作答");

    const slots = rounds.inspect(roundId);
    const wrong = (id: string) => (["A", "B", "C"] as const).find((o) => o !== id)!;
    let last;
    for (let i = 0; i < 5; i++) {
      const answerId = slots[i]!.question!.answerId;
      // 前 3 題答對，後 2 題答錯
      last = rounds.answer(roundId, i, i < 3 ? answerId : wrong(answerId));
      expect(last.correct).toBe(i < 3);
    }
    expect(last).toMatchObject({ answered: 5, total: 5, score: 3 });
  });
});

describe("選項隨機排序", () => {
  const q = categories[0]!.examples[0]!;

  it("打亂後正解的內容不變，且 id 依序是 A、B、C…", () => {
    for (let i = 0; i < 50; i++) {
      const s = shuffleOptions(q, Math.random);
      expect(s.options.map((o) => o.id)).toEqual(["A", "B", "C", "D"].slice(0, q.options.length));
      const correctText = q.options.find((o) => o.id === q.answerId)!.text;
      expect(s.options.find((o) => o.id === s.answerId)!.text).toBe(correctText);
      expect(new Set(s.options.map((o) => o.text))).toEqual(new Set(q.options.map((o) => o.text)));
    }
  });

  it("正解會出現在每一個位置", () => {
    const positions = new Set<string>();
    for (let i = 0; i < 200; i++) positions.add(shuffleOptions(q, Math.random).answerId);
    expect(positions.size).toBe(q.options.length);
  });
});
