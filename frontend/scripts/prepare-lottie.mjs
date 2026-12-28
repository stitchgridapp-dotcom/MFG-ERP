import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const sourceDir = path.join(root, "source-animations");
const outputDir = path.join(root, "public", "animations");

const jobs = [
  ["Premium_Realistic_ERP_Authentication_v1.json", "mfg-erp-desktop.json"],
  ["Premium_Realistic_ERP_Authentication_v3.json", "mfg-erp-mobile.json"]
];

const removeLayerNames = new Set([
  "email_value", "pw_value", "pw_text", "pw_dots",
  "button_label", "eye_icon", "forgot_link", "remember",
  "remember_box", "success_msg", "invite_link"
]);

fs.mkdirSync(outputDir, { recursive: true });

for (const [sourceName, outputName] of jobs) {
  const sourcePath = path.join(sourceDir, sourceName);
  if (!fs.existsSync(sourcePath)) {
    throw new Error("Missing source animation: " + sourcePath);
  }

  const animation = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  const before = animation.layers?.length || 0;
  animation.layers = (animation.layers || []).filter((layer) => !removeLayerNames.has(layer.nm));
  const after = animation.layers.length;

  fs.writeFileSync(path.join(outputDir, outputName), JSON.stringify(animation));
  console.log(`Prepared ${outputName}: ${before} -> ${after} layers`);
}

console.log("Lottie runtime files are ready in public/animations.");
