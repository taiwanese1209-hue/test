// 檢查所有類別的 guide.md 與 example.json
import { loadCategories } from "../src/categories.js";
import { config } from "../src/config.js";

try {
  const categories = await loadCategories(config.contentDir);
  console.log(`✅ ${categories.length} 個類別全部通過：`);
  for (const c of categories) {
    const formats = [...new Set(c.examples.map((e) => e.format))].join("、");
    console.log(`  - ${c.id}（${c.title}）：${c.examples.length} 題詐騙範例、${c.legit.length} 題正常情境，格式 ${formats}`);
  }
} catch (err) {
  console.error(`❌ ${(err as Error).message}`);
  process.exit(1);
}
