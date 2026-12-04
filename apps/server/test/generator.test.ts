import { describe, expect, it } from "vitest";
import type { Question } from "@game/shared";
import { repairQuestion } from "../src/generator.js";

const base: Question = {
  format: "chat",
  intro: "情境",
  contactName: "某人",
  contactDetail: "",
  title: "",
  messages: [
    { sender: "them", text: "一" },
    { sender: "them", text: "二" },
    { sender: "them", text: "三" },
  ],
  question: "怎麼做？",
  options: [
    { id: "A", text: "甲" },
    { id: "B", text: "乙" },
  ],
  answerId: "A",
  explanation: "說明",
  redFlags: [],
};

describe("repairQuestion", () => {
  it("移除超出範圍與重複的破綻，保留有效的（-1 代表標題列）", () => {
    const q = repairQuestion({
      ...base,
      redFlags: [
        { messageIndex: 1, reason: "有效" },
        { messageIndex: 7, reason: "超出範圍" },
        { messageIndex: -1, reason: "標題列（網址）" },
        { messageIndex: -2, reason: "負數" },
        { messageIndex: 1, reason: "重複" },
        { messageIndex: 2, reason: "有效" },
      ],
    });
    expect(q.redFlags).toEqual([
      { messageIndex: 1, reason: "有效" },
      { messageIndex: -1, reason: "標題列（網址）" },
      { messageIndex: 2, reason: "有效" },
    ]);
  });

  it("全部無效時留下空陣列，交給檢查判定失敗", () => {
    expect(repairQuestion({ ...base, redFlags: [{ messageIndex: 3, reason: "x" }] }).redFlags).toEqual([]);
  });
});
