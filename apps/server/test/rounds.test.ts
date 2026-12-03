import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Question } from "@game/shared";
import { loadCategories } from "../src/categories.js";
import { createRoundManager } from "../src/rounds.js";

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

const liveQuestion = (c: (typeof categories)[number]): Question => ({ ...c.example, intro: "AI 生成的新情境" });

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

describe("出題與作答", () => {
  it("每題都要等滿固定時間才出現，回傳內容不含答案", async () => {
    const { rounds, clock } = setup(async (c) => liveQuestion(c));
    const { roundId } = rounds.createRound();
    await rounds.settle(roundId);

    const first = rounds.nextQuestion(roundId, 0);
    expect(first).toMatchObject({ status: "pending", waitMs: DELAY, delayMs: DELAY });
    clock.advance(DELAY - 1);
    expect(rounds.nextQuestion(roundId, 0).status).toBe("pending");
    clock.advance(1);
    const ready = rounds.nextQuestion(roundId, 0);
    expect(ready.status).toBe("ready");
    if (ready.status !== "ready") return;
    expect(ready.question).not.toHaveProperty("answerId");
    expect(ready.question).not.toHaveProperty("explanation");
    expect(ready.question).not.toHaveProperty("redFlags");
  });

  it("生成太慢時，即使時間到了也繼續等", async () => {
    let resolve!: (q: Question) => void;
    const { rounds, clock } = setup((c) => new Promise((r) => (resolve = (q) => r(q ?? liveQuestion(c)))));
    const { roundId } = rounds.createRound();
    const live = rounds.inspect(roundId).findIndex((s) => s.source === "live");
    // 先把前面的題目答完
    for (let i = 0; i < live; i++) {
      rounds.nextQuestion(roundId, i);
      clock.advance(DELAY);
      rounds.nextQuestion(roundId, i);
      rounds.answer(roundId, i, "A");
    }
    rounds.nextQuestion(roundId, live);
    clock.advance(DELAY);
    expect(rounds.nextQuestion(roundId, live).status).toBe("pending");
    resolve(undefined as unknown as Question);
    await rounds.settle(roundId);
    expect(rounds.nextQuestion(roundId, live).status).toBe("ready");
  });

  it("答完 5 題後計分正確，且必須依序作答", async () => {
    const { rounds, clock } = setup(async (c) => liveQuestion(c));
    const { roundId } = rounds.createRound();
    await rounds.settle(roundId);
    expect(() => rounds.nextQuestion(roundId, 1)).toThrow("請依序作答");
    expect(() => rounds.answer(roundId, 0, "A")).toThrow("題目尚未出現");

    const slots = rounds.inspect(roundId);
    const wrong = (id: string) => (["A", "B", "C"] as const).find((o) => o !== id)!;
    let last;
    for (let i = 0; i < 5; i++) {
      rounds.nextQuestion(roundId, i);
      clock.advance(DELAY);
      expect(rounds.nextQuestion(roundId, i).status).toBe("ready");
      // 測試用的即時生成題沿用範例的正解，所以可以從類別查出答案
      const answerId = categories.find((c) => c.id === slots[i]!.categoryId)!.example.answerId;
      // 前 3 題答對，後 2 題答錯
      last = rounds.answer(roundId, i, i < 3 ? answerId : wrong(answerId));
      expect(last.correct).toBe(i < 3);
    }
    expect(last).toMatchObject({ answered: 5, total: 5, score: 3 });
  });
});
