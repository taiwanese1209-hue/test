import fs from "node:fs/promises";
import path from "node:path";
import { QuestionSchema, validateQuestion, type Question } from "@game/shared";

export interface Category {
  id: string;
  title: string;
  /** guide.md 全文，AI 生成時的出題指示 */
  guide: string;
  example: Question;
}

/** 讀入所有類別。任何一個類別格式錯誤就丟出錯誤，並列出所有問題。 */
export async function loadCategories(dir: string): Promise<Category[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const categories: Category[] = [];
  const problems: string[] = [];

  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const base = path.join(dir, entry.name);
    try {
      const guide = await fs.readFile(path.join(base, "guide.md"), "utf8");
      const raw = JSON.parse(await fs.readFile(path.join(base, "example.json"), "utf8"));
      const parsed = QuestionSchema.safeParse(raw);
      if (!parsed.success) {
        problems.push(`${entry.name}/example.json：${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("；")}`);
        continue;
      }
      const errors = validateQuestion(parsed.data);
      if (errors.length) {
        problems.push(`${entry.name}/example.json：${errors.join("；")}`);
        continue;
      }
      const title = guide.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? entry.name;
      categories.push({ id: entry.name, title, guide, example: parsed.data });
    } catch (err) {
      problems.push(`${entry.name}：${(err as Error).message}`);
    }
  }

  if (problems.length) {
    throw new Error(`題庫有 ${problems.length} 個問題：\n- ${problems.join("\n- ")}`);
  }
  return categories;
}
