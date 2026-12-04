import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { QuestionSchema, validateQuestion, type Question } from "@game/shared";
import type { Category } from "./categories.js";
import { config } from "./config.js";

export type GenerateFn = (category: Category) => Promise<Question>;

const SYSTEM_PROMPT = `你是台灣防詐騙教育遊戲的出題者。這個遊戲讓民眾在銀行等待辦理業務時，用手機練習辨識金融詐騙。

請依照使用者提供的「類別說明」，生成一道全新的題目：
- 全部使用台灣常用的繁體中文，語氣自然、貼近真實生活，像真的會收到的訊息或電話。
- 情境要和範例不同：換人物、換說詞、換細節，但難度、長度和格式要和範例相近。
- messages 3～8 則為佳；options 3～4 個，id 依序用 A、B、C、D；只有一個正解。
- 錯誤選項要看起來有點道理，不能一眼就看出是錯的。
- redFlags 指出對話中的破綻，messageIndex 是 messages 陣列的索引：第一則是 0，最後一則是「messages 數量減 1」，不可超出範圍。
- explanation 用 2～4 句話說明為什麼這是詐騙、正確做法是什麼，可以提醒撥打 165 反詐騙專線。
- 所有人名、公司名、店名、帳號都必須虛構，不可使用真實企業或銀行的名稱。
- 電話號碼必須用 X 遮蔽部分數字（例如 09XX-XXX-381、02-XXXX-5281）；165、110 等官方專線除外。
- 網址一律使用 .example 結尾的虛構網域（例如 https://tw-bank-verify.example/login）。
- 防詐知識必須正確，不可提供錯誤的處理方式。`;

const client = new Anthropic();

export const generateQuestion: GenerateFn = async (category) => {
  const response = await client.messages.parse(
    {
      model: config.model,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      output_config: { effort: "low", format: zodOutputFormat(QuestionSchema) },
      messages: [
        {
          role: "user",
          content: `<category_guide>\n${category.guide}\n</category_guide>\n\n<example>\n${JSON.stringify(category.example, null, 2)}\n</example>\n\n請依照類別說明，生成一道與範例不同的新題目。`,
        },
      ],
    },
    // 逾時就直接放棄、改用備援題，不重試（重試會超過固定的等待時間）
    { timeout: config.generationTimeoutMs, maxRetries: 0 },
  );

  if (response.stop_reason === "refusal") throw new Error("模型拒絕生成");
  if (response.stop_reason === "max_tokens") throw new Error("輸出被截斷");
  if (!response.parsed_output) throw new Error("輸出無法解析");
  const question = repairQuestion(response.parsed_output);
  const errors = validateQuestion(question);
  if (errors.length) throw new Error(`生成的題目未通過檢查：${errors.join("；")}`);
  return question;
};

/**
 * 修正 AI 偶爾會犯、但不影響題目本身的小錯：
 * 移除超出訊息範圍或重複的破綻標記。修正後若一個破綻都不剩，交給 validateQuestion 判定失敗。
 */
export function repairQuestion(q: Question): Question {
  const seen = new Set<number>();
  const redFlags = q.redFlags.filter((f) => {
    if (!Number.isInteger(f.messageIndex) || f.messageIndex < 0 || f.messageIndex >= q.messages.length) return false;
    if (seen.has(f.messageIndex)) return false;
    seen.add(f.messageIndex);
    return true;
  });
  return { ...q, redFlags };
}
