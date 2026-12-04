import fs from "node:fs/promises";
import path from "node:path";
import { QuestionSchema, validateQuestion, type Question } from "@game/shared";

export interface Category {
  id: string;
  title: string;
  /** guide.md 全文，AI 生成時的出題指示 */
  guide: string;
  /** examples/ 資料夾裡的所有詐騙範例題 */
  examples: Question[];
  /** legit/ 資料夾裡的正常情境題（可以沒有） */
  legit: Question[];
}

/**
 * 讀入所有類別：每個類別是一個資料夾，內含 guide.md、examples/*.json（詐騙題），
 * 以及選擇性的 legit/*.json（正常情境題）。
 * 任何一個檔案格式錯誤就丟出錯誤，並列出所有問題。
 */
export async function loadCategories(dir: string): Promise<Category[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const categories: Category[] = [];
  const problems: string[] = [];

  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const base = path.join(dir, entry.name);
    try {
      const guide = await fs.readFile(path.join(base, "guide.md"), "utf8");
      if (await exists(path.join(base, "example.json"))) {
        problems.push(`${entry.name}/example.json：請改放到 ${entry.name}/examples/ 資料夾，例如 examples/01.json`);
        continue;
      }
      const examplesDir = path.join(base, "examples");
      const files = (await exists(examplesDir))
        ? (await fs.readdir(examplesDir)).filter((f) => f.endsWith(".json")).sort()
        : [];
      if (files.length === 0) {
        problems.push(`${entry.name}：examples/ 資料夾裡至少要有一個 .json 範例題`);
        continue;
      }

      const examples = await readQuestions(examplesDir, files, `${entry.name}/examples`, false, problems);
      const legitDir = path.join(base, "legit");
      const legitFiles = (await exists(legitDir))
        ? (await fs.readdir(legitDir)).filter((f) => f.endsWith(".json")).sort()
        : [];
      const legit = await readQuestions(legitDir, legitFiles, `${entry.name}/legit`, true, problems);
      const title = guide.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? entry.name;
      if (examples.length) categories.push({ id: entry.name, title, guide, examples, legit });
    } catch (err) {
      problems.push(`${entry.name}：${(err as Error).message}`);
    }
  }

  if (problems.length) {
    throw new Error(`題庫有 ${problems.length} 個問題：\n- ${problems.join("\n- ")}`);
  }
  return categories;
}

async function readQuestions(
  dir: string,
  files: string[],
  labelPrefix: string,
  legit: boolean,
  problems: string[],
): Promise<Question[]> {
  const questions: Question[] = [];
  for (const file of files) {
    const label = `${labelPrefix}/${file}`;
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(path.join(dir, file), "utf8"));
    } catch (err) {
      problems.push(`${label}：不是有效的 JSON（${(err as Error).message}）`);
      continue;
    }
    const parsed = QuestionSchema.safeParse(raw);
    if (!parsed.success) {
      problems.push(`${label}：${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("；")}`);
      continue;
    }
    const errors = validateQuestion(parsed.data, { legit });
    if (errors.length) {
      problems.push(`${label}：${errors.join("；")}`);
      continue;
    }
    questions.push(parsed.data);
  }
  return questions;
}

async function exists(p: string) {
  return fs.access(p).then(
    () => true,
    () => false,
  );
}
