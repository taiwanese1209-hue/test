import { z } from "zod";

/**
 * 情境呈現方式：
 * chat 聊天訊息、sms 手機簡訊、call 來電逐字稿、
 * email 電子郵件、social 社群貼文、web 網頁畫面
 */
export const FormatSchema = z.enum(["chat", "sms", "call", "email", "social", "web"]);
export type Format = z.infer<typeof FormatSchema>;

export const OptionIdSchema = z.enum(["A", "B", "C", "D"]);
export type OptionId = z.infer<typeof OptionIdSchema>;

export const MessageSchema = z.object({
  /**
   * them = 對方的內容（聊天訊息、信件段落、貼文段落、網頁內容）
   * me = 玩家說的話或留言
   * system = 系統提示（例如「未接來電」）；在 social 是其他人的留言，在 web 是輸入欄位或按鈕
   */
  sender: z.enum(["them", "me", "system"]),
  text: z.string(),
});
export type Message = z.infer<typeof MessageSchema>;

export const OptionSchema = z.object({
  id: OptionIdSchema,
  text: z.string(),
});
export type Option = z.infer<typeof OptionSchema>;

/**
 * 詐騙題：破綻。正常情境題（legit）：讓人可以放心的地方。
 */
export const RedFlagSchema = z.object({
  /** 對應 messages 陣列的索引（從 0 開始）；-1 代表標題列（對方名稱、電話、寄件地址或網址） */
  messageIndex: z.number().int(),
  reason: z.string(),
});
export type RedFlag = z.infer<typeof RedFlagSchema>;

/**
 * 一道完整的題目。類別的 example.json 與 AI 即時生成的結果都必須符合這個格式。
 * 這個 schema 也直接交給 Claude 當作結構化輸出的格式，所以只用 JSON Schema 支援的基本型別；
 * 長度、索引範圍等規則放在 validateQuestion 檢查。
 */
export const QuestionSchema = z.object({
  format: FormatSchema,
  /** 一句話交代情境，例如「下班途中，你收到一則簡訊」 */
  intro: z.string(),
  /** 對方顯示名稱：聯絡人、寄件人、粉專名稱或網站名稱，例如「王小姐」「未知來電」 */
  contactName: z.string(),
  /** 補充資訊：電話號碼、LINE ID、寄件地址、貼文時間或網址列的網址；沒有時給空字串 */
  contactDetail: z.string(),
  /** email 的主旨、web 的網頁標題；其他格式給空字串 */
  title: z.string(),
  messages: z.array(MessageSchema),
  /** 題目問句，例如「你應該怎麼做？」 */
  question: z.string(),
  options: z.array(OptionSchema),
  answerId: OptionIdSchema,
  /** 答題後顯示的說明 */
  explanation: z.string(),
  redFlags: z.array(RedFlagSchema),
});
export type Question = z.infer<typeof QuestionSchema>;

/** 送到前端作答時的題目：拿掉答案、解說與破綻 */
export type PublicQuestion = Omit<Question, "answerId" | "explanation" | "redFlags">;

export function toPublicQuestion(q: Question): PublicQuestion {
  const { answerId: _a, explanation: _e, redFlags: _r, ...rest } = q;
  return rest;
}

const ALLOWED_NUMBERS = new Set(["165", "110", "113", "1999"]);

/**
 * 檢查 schema 表達不了的規則。回傳錯誤訊息陣列，空陣列代表通過。
 * - 訊息數量、選項數量合理
 * - 正解存在於選項中、選項 id 不重複
 * - 破綻索引在訊息範圍內
 * - 不出現可能是真實的電話號碼或網域（避免撞到真人或真實網站）
 */
export function validateQuestion(q: Question, opts: { legit?: boolean } = {}): string[] {
  const errors: string[] = [];
  if (q.messages.length < 1 || q.messages.length > 14) errors.push("messages 數量需介於 1～14");
  if (q.options.length < 2 || q.options.length > 4) errors.push("options 數量需介於 2～4");
  const ids = q.options.map((o) => o.id);
  if (new Set(ids).size !== ids.length) errors.push("options 的 id 重複");
  if (!ids.includes(q.answerId)) errors.push(`answerId ${q.answerId} 不在選項中`);
  for (const f of q.redFlags) {
    if (f.messageIndex < -1 || f.messageIndex >= q.messages.length) {
      errors.push(`redFlags 的 messageIndex ${f.messageIndex} 超出範圍`);
    }
  }
  if (q.redFlags.length === 0) {
    errors.push(opts.legit ? "至少要有一個 redFlag（正常情境裡標出可以放心的地方）" : "至少要有一個 redFlag");
  }
  // 出題時選項順序會被打亂，解說若寫「答案是 C」就會對不上
  if (/(選項|答案|選擇?)\s*[是為：:]?\s*[（(「]?[A-D](?![A-Za-z])|[（(][A-D][)）]/.test(q.explanation)) {
    errors.push("explanation 不可提到選項代號（例如「答案是 C」），因為出題時選項順序會被打亂");
  }

  const texts = [q.intro, q.contactName, q.contactDetail, q.title, ...q.messages.map((m) => m.text)];
  for (const t of texts) {
    // 連續 8 位以上的數字（允許 - 與空白分隔）且未用 X 遮蔽 → 可能是真實號碼
    for (const m of t.matchAll(/\+?\d[\d\- ]{6,}\d/g)) {
      const digits = m[0].replace(/\D/g, "");
      if (digits.length >= 8 && !ALLOWED_NUMBERS.has(digits)) {
        errors.push(`疑似真實號碼「${m[0]}」，請用 X 遮蔽部分數字`);
      }
    }
    // 網域只能使用保留的 .example / .test / .invalid，或政府官方的 165 網站
    for (const m of t.matchAll(/\b[a-z0-9][a-z0-9\-]*(?:\.[a-z0-9\-]+)*\.[a-z]{2,}\b/gi)) {
      const host = m[0].toLowerCase();
      if (/\.(example|test|invalid)$/.test(host) || host === "165.npa.gov.tw") continue;
      errors.push(`網域「${m[0]}」需使用 .example 結尾的虛構網域`);
    }
  }
  // 正常情境不能教民眾「點連結也沒關係」：訊息內容裡不可以有任何網址
  if (opts.legit) {
    for (const [i, m] of q.messages.entries()) {
      if (/https?:\/\/|www\.|\b[a-z0-9][a-z0-9\-]*(?:\.[a-z0-9\-]+)*\.[a-z]{2,}\b/i.test(m.text)) {
        errors.push(`正常情境的 messages[${i}] 不可以包含網址或網域，避免教民眾點擊訊息裡的連結`);
      }
    }
  }
  return errors;
}

// ---- API 型別 ----

export interface CreateRoundResponse {
  roundId: string;
  total: number;
}

/** 開局後一次取得整局的題目；準備好之前回傳 pending */
export type RoundQuestionsResponse =
  | { status: "pending"; waitMs: number; delayMs: number }
  | { status: "ready"; questions: PublicQuestion[] };

export interface AnswerRequest {
  optionId: OptionId;
}

export interface AnswerResponse {
  correct: boolean;
  /** 這一題是不是詐騙；false 代表正常情境，redFlags 是「可以放心的地方」 */
  isScam: boolean;
  answerId: OptionId;
  explanation: string;
  redFlags: RedFlag[];
  score: number;
  answered: number;
  total: number;
}
