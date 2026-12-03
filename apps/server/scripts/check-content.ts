// 檢查所有類別的 guide.md 與 example.json
import { loadCategories } from "../src/categories.js";
import { config } from "../src/config.js";

try {
  const categories = await loadCategories(config.contentDir);
  console.log(`✅ ${categories.length} 個類別全部通過：`);
  for (const c of categories) console.log(`  - ${c.id}（${c.title}）`);
} catch (err) {
  console.error(`❌ ${(err as Error).message}`);
  process.exit(1);
}
