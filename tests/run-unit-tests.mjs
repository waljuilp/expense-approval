import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });
const commitResult = git("rev-parse", "HEAD");
const statusResult = git("status", "--porcelain", "--untracked-files=all", "--", ".", ":(exclude).github/test-reports/unit/**");
if (commitResult.status !== 0 || statusResult.status !== 0) {
  console.error("Git-version tietoja ei voitu selvittää; ajon commit ja työpuun tila ovat tuntemattomia.");
}
const now = new Date();
const parent = join(root, ".github", "test-reports", "unit");
mkdirSync(parent, { recursive: true });
const prefix = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const directory = mkdtempSync(join(parent, `${prefix}-`));
const metadata = {
  startedAt: now.toISOString(),
  commit: commitResult.status === 0 ? commitResult.stdout.trim() : null,
  dirty: statusResult.status === 0 ? statusResult.stdout.trim().length > 0 : null,
  status: "RUNNING",
  exitCode: null,
};
function writeMetadata() {
  const temporary = join(directory, "metadata.tmp");
  writeFileSync(temporary, `${JSON.stringify(metadata, null, 2)}\n`);
  renameSync(temporary, join(directory, "metadata.json"));
}
writeMetadata();
const testFiles = readdirSync(join(root, "tests"), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".test.mjs"))
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();
const result = testFiles.length ? spawnSync(process.execPath, [
  "--test", "--experimental-test-coverage", "--test-coverage-include=expense-logic.js",
  "--test-reporter=spec", "--test-reporter-destination=stdout",
  "--test-reporter=junit", `--test-reporter-destination=${join(directory, "junit.xml")}`,
  ...testFiles,
], { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 })
  : { status: 1, stdout: "", stderr: "Yksikkötestejä ei löytynyt.\n" };
const output = `${result.stdout || ""}${result.stderr || ""}${result.error ? `${result.error.message}\n` : ""}`;
writeFileSync(join(directory, "output.txt"), output);
process.stdout.write(result.stdout || "");
process.stderr.write(result.stderr || "");
if (result.error) console.error("Yksikkötestien käynnistys epäonnistui:", result.error);
metadata.finishedAt = new Date().toISOString();
metadata.exitCode = result.status ?? 1;
metadata.signal = result.signal || null;
metadata.status = result.status === 0 && !result.error ? "PASS" : "FAIL";
writeMetadata();
console.log(`Yksikkötestiraportit: ${directory}`);
process.exitCode = metadata.status === "PASS" ? 0 : (result.status || 1);
