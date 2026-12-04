// 產生可列印的 QR code（PNG 與 SVG）
// 用法：npm run qr -w @game/server -- https://你的網址
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const url = process.argv[2];
if (!url || !/^https?:\/\//.test(url)) {
  console.error("請提供網址，例如：npm run qr -w @game/server -- https://anti-fraud-game.onrender.com");
  process.exit(1);
}

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
// 錯誤修正等級 M：號碼單上若有些許污損仍能掃描；margin 是四周留白的格數
const options = { errorCorrectionLevel: "M" as const, margin: 2 };
const png = path.join(outDir, "qrcode.png");
const svg = path.join(outDir, "qrcode.svg");
await QRCode.toFile(png, url, { ...options, width: 1200 });
await QRCode.toFile(svg, url, { ...options, type: "svg" });
console.log(`已產生 QR code（網址：${url}）：\n  ${png}（高解析度圖片）\n  ${svg}（向量檔，印刷時放大也不會模糊）`);
