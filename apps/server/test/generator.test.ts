import { describe, expect, it } from "vitest";
import { validateQuestion, type Question } from "@game/shared";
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

describe("validateQuestion：解說不可提到選項代號", () => {
  const withFlag = { ...base, redFlags: [{ messageIndex: 0, reason: "x" }] };
  it.each(["正確答案是 C，因為…", "選項A看起來合理，但…", "應該選（B）才對", "答案：D"])("拒絕「%s」", (explanation) => {
    expect(validateQuestion({ ...withFlag, explanation }).join()).toContain("選項代號");
  });
  it.each(["請撥打 165 查證。", "ATM 沒有解除分期的功能。", "收到 OTP 驗證碼不要給別人。"])("接受「%s」", (explanation) => {
    expect(validateQuestion({ ...withFlag, explanation })).toEqual([]);
  });
});

describe("validateQuestion：正常情境不可有網址", () => {
  const legitBase = { ...base, redFlags: [{ messageIndex: 0, reason: "沒有連結" }] };
  it("訊息裡有網址就拒絕", () => {
    const q = { ...legitBase, messages: [{ sender: "them" as const, text: "請點 https://bank.example/login 查看" }] };
    expect(validateQuestion(q, { legit: true }).join()).toContain("不可以包含網址");
    // 同樣的內容當作詐騙題則允許（網域是 .example）
    expect(validateQuestion(q)).toEqual([]);
  });
  it("沒有網址就通過", () => {
    expect(validateQuestion(legitBase, { legit: true })).toEqual([]);
  });
});
