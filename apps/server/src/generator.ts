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
- redFlags 指出破綻，messageIndex 是 messages 陣列的索引：第一則是 0，最後一則是「messages 數量減 1」，不可超出範圍。
  破綻若在對方名稱、電話、寄件地址或網址上，messageIndex 用 -1。
- format 依類別說明選擇，各欄位的用法：
  - chat 聊天訊息／sms 手機簡訊：contactName 是對方名稱或號碼；messages 是一來一往的訊息；title 給空字串。
  - call 來電：contactName 通常是「未知來電」，contactDetail 是來電號碼；messages 是通話逐字稿；title 給空字串。
  - email 電子郵件：contactName 是寄件人名稱，contactDetail 是寄件地址；title 是信件主旨；messages 的 them 是信件內文的段落。
  - social 社群貼文：contactName 是發文的帳號或粉專，contactDetail 是「贊助」「2 小時前」之類的資訊；messages 的 them 是貼文段落，system 是其他人的留言（格式「名字：留言內容」），me 是你的留言；title 給空字串。
  - web 網頁畫面：contactName 是網站名稱，contactDetail 是網址列的完整網址；title 是網頁大標題；messages 的 them 是網頁內容段落，system 是輸入欄位或按鈕（例如「輸入欄位：信用卡號」「按鈕：確認付款」）。
- explanation 用 2～4 句話說明為什麼這是詐騙、正確做法是什麼，可以提醒撥打 165 反詐騙專線。
  不可提到選項代號（例如「答案是 C」「選項 A」），因為出題時選項順序會被打亂。
- 所有人名、公司名、店名、帳號都必須虛構，不可使用真實企業或銀行的名稱。
- 電話號碼必須用 X 遮蔽部分數字（例如 09XX-XXX-381、02-XXXX-5281）；165、110 等官方專線除外。
- 網址一律使用 .example 結尾的虛構網域（例如 https://tw-bank-verify.example/login）。
- 防詐知識必須正確，不可提供錯誤的處理方式。`;

const client = new Anthropic();

/** 範例最多附 3 題（隨機挑），避免 prompt 太長、生成變慢 */
function examplesForPrompt(category: Category): string {
  const picked = [...category.examples].sort(() => Math.random() - 0.5).slice(0, 3);
  return picked.map((e, i) => `<example index="${i + 1}">\n${JSON.stringify(e, null, 2)}\n</example>`).join("\n\n");
}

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
          content: `<category_guide>\n${category.guide}\n</category_guide>\n\n${examplesForPrompt(category)}\n\n請依照類別說明，生成一道與所有範例都不同的新題目。`,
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
    // -1 代表標題列（對方名稱、電話、寄件地址或網址）
    if (!Number.isInteger(f.messageIndex) || f.messageIndex < -1 || f.messageIndex >= q.messages.length) return false;
    if (seen.has(f.messageIndex)) return false;
    seen.add(f.messageIndex);
    return true;
  });
  return { ...q, redFlags };
}
