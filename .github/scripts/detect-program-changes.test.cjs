// Run with: node .github/scripts/detect-program-changes.test.cjs
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const script = path.join(__dirname, "detect-program-changes.cjs");
const { classifyChangedPaths, isProgramPath } = require(script);
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "switchyard-program-changes-"));

// Documentation and repository bookkeeping must never trigger an installer
// build: these changes cannot reach the app bundle.
for (const path of [
  "README.md",
  "SECURITY.md",
  "body.md",
  "AGENTS.md",
  "docs/setup.md",
  "docs/images/device-manager.png",
  "LICENSE.md",
  "LICENSE",
  "NOTICE",
  "CODE_OF_CONDUCT.md",
  "CONTRIBUTING.md",
  ".github/workflows/pre-release.yml",
  ".github/scripts/detect-program-changes.cjs",
  ".github/pull_request_template.md",
  ".github/ISSUE_TEMPLATE/bug_report.yml",
  ".github/dependabot.yml",
  ".vscode/settings.json",
  ".gitattributes",
  ".gitignore",
  ".editorconfig",
  "renovate.json",
]) {
  assert.equal(isProgramPath(path), false, `${path} should not build installers`);
}

// Anything that ships, or that the build consumes, still cuts a release.
for (const path of [
  "src/main.ts",
  "src/style.css",
  "src/updates.test.ts",
  "src/version.json",
  "src-tauri/Cargo.toml",
  "src-tauri/Cargo.lock",
  "src-tauri/src/main.rs",
  "src-tauri/tauri.conf.json",
  "src-tauri/icons/icon.ico",
  "index.html",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "vitest.config.ts",
  ".github/release-major-version",
  // The workflow that builds and signs the installers shapes what ships.
  ".github/workflows/build-installers.yml",
  // Prose inside the packaged trees can be bundled or included by the app.
  "src/notes.md",
  "src-tauri/resources/help.md",
  "unknown-file.bin",
]) {
  assert.equal(isProgramPath(path), true, `${path} should build installers`);
}

const docsOnly = classifyChangedPaths(["README.md", "", "docs/setup.md", "README.md", "body.md"]);
assert.equal(docsOnly.programChanged, false);
assert.deepEqual(docsOnly.programFiles, []);
assert.deepEqual(docsOnly.ignoredFiles, ["README.md", "docs/setup.md", "body.md"]);

const mixed = classifyChangedPaths(["README.md", "src/main.ts"]);
assert.equal(mixed.programChanged, true);
assert.deepEqual(mixed.programFiles, ["src/main.ts"]);

// A documentation-only merge that also edits the installer workflow still
// builds: the change alters the artifact even though no source file moved.
const installers = classifyChangedPaths(["README.md", ".github/workflows/build-installers.yml"]);
assert.equal(installers.programChanged, true);
assert.deepEqual(installers.programFiles, [".github/workflows/build-installers.yml"]);

// Windows-style separators and a leading ./ must classify the same way.
assert.equal(isProgramPath(".\\src\\updates.test.ts"), true);
assert.equal(isProgramPath("./docs/setup.md"), false);

function run(pathList, { writeFile = true } = {}) {
  const listPath = path.join(workspace, "changed-paths.txt");
  if (writeFile) {
    fs.writeFileSync(listPath, pathList);
  }
  const githubOutput = path.join(workspace, "github-output.txt");
  fs.rmSync(githubOutput, { force: true });
  const env = { ...process.env, GITHUB_OUTPUT: githubOutput };
  const result = spawnSync(process.execPath, [script, listPath], { encoding: "utf8", env });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
    githubOutput: fs.existsSync(githubOutput) ? fs.readFileSync(githubOutput, "utf8") : "",
  };
}

const skipped = run("README.md\r\n.github/workflows/bumpversion.yml\r\n");
assert.equal(skipped.status, 0, skipped.output);
assert.equal(skipped.githubOutput, "program_changed=false\n");
assert.match(skipped.output, /no installer build needed/);
assert.equal(JSON.parse(skipped.output.trim().split("\n").pop()).programChanged, false);

const built = run("docs/setup.md\nsrc/main.ts\n");
assert.equal(built.status, 0, built.output);
assert.equal(built.githubOutput, "program_changed=true\n");
assert.equal(JSON.parse(built.output.trim().split("\n").pop()).programChanged, true);

// Unknown input fails the step instead of skipping a release.
const empty = run("\n\r\n");
assert.equal(empty.status, 1);
assert.match(empty.output, /::error::/);

const missing = run("", { writeFile: false });
assert.equal(missing.status, 1);
assert.match(missing.output, /::error::/);

const noArguments = spawnSync(process.execPath, [script], { encoding: "utf8" });
assert.equal(noArguments.status, 2);

fs.rmSync(workspace, { recursive: true, force: true });
console.log("detect-program-changes tests passed");
