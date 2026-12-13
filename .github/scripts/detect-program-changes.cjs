// Decides whether a merge changed the shipped program or only documentation and
// repository bookkeeping, so the release workflows can skip the installer
// builds (and the release that needs them) for a merge that cannot change the
// app.
//
// Run in a release workflow against the merge commit's incoming changes:
//   git diff --name-only "${GITHUB_SHA}^1" "${GITHUB_SHA}" > "$RUNNER_TEMP/changed-paths.txt"
//   node .github/scripts/detect-program-changes.cjs "$RUNNER_TEMP/changed-paths.txt"
//
// Writes program_changed=true|false to $GITHUB_OUTPUT. The classifier fails
// closed: a missing or empty change list stops the step, and any path it does
// not recognize counts as a program change, so a release is never skipped on
// unknown input.
const { appendFileSync, existsSync, readFileSync } = require("node:fs");

// Whole trees whose only job is documentation or repository maintenance.
const NON_PROGRAM_PREFIXES = [".github/", "docs/", ".vscode/", ".devcontainer/"];

// Root-level repository files that never reach the app bundle.
const NON_PROGRAM_FILES = new Set([
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  ".gitmessage",
  "CODEOWNERS",
  "renovate.json",
]);

// Licence and contributor paperwork, with or without an extension.
const NON_PROGRAM_NAME = /^(?:LICEN[CS]E|COPYING|NOTICE|AUTHORS|CONTRIBUTORS|FUNDING)(?:\.[^/]*)?$/i;

// Trees that the installer build packages or that produce the shipped bundle.
// Prose inside them can reach the app (a bundled resource, a document the Rust
// code includes), so the documentation rule never applies there.
const SHIPPED_PREFIXES = ["src/", "src-tauri/"];

// Requests a major version, and the workflow that actually builds and signs the
// installers: both change what ships, so neither may be skipped as
// bookkeeping.
const ALWAYS_PROGRAM = new Set([
  ".github/release-major-version",
  ".github/workflows/build-installers.yml",
]);

function normalize(candidate) {
  return String(candidate).replace(/\\/g, "/").replace(/^\.\//, "").trim();
}

function isProgramPath(candidate) {
  const path = normalize(candidate);
  if (!path) {
    return false;
  }
  if (ALWAYS_PROGRAM.has(path)) {
    return true;
  }
  if (NON_PROGRAM_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return false;
  }
  // Prose documents are documentation, including the release notes at the
  // repository root, but only outside the trees the installer packages: a
  // markdown file under src/ or src-tauri/ can be bundled or included by the
  // Rust code, so it must still cut a release.
  if (!SHIPPED_PREFIXES.some((prefix) => path.startsWith(prefix)) && /\.(?:md|markdown|rst|adoc)$/i.test(path)) {
    return false;
  }
  if (!path.includes("/")) {
    if (NON_PROGRAM_FILES.has(path) || NON_PROGRAM_NAME.test(path)) {
      return false;
    }
  }
  // Everything else ships: the frontend, the Rust backend, build inputs, tests
  // that the build type-checks, and anything the classifier does not know.
  return true;
}

function classifyChangedPaths(paths) {
  const programFiles = [];
  const ignoredFiles = [];
  const seen = new Set();
  for (const candidate of paths) {
    const path = normalize(candidate);
    if (!path || seen.has(path)) {
      continue;
    }
    seen.add(path);
    (isProgramPath(path) ? programFiles : ignoredFiles).push(path);
  }
  return { programChanged: programFiles.length > 0, programFiles, ignoredFiles };
}

function writeOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  }
}

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error("usage: detect-program-changes.cjs <changed-paths-file>");
    process.exit(2);
  }
  if (!existsSync(input)) {
    console.error(`::error::The changed-path list ${input} is missing; refusing to skip the release.`);
    process.exit(1);
  }
  const paths = readFileSync(input, "utf8").split(/\r?\n/);
  if (!paths.some((path) => normalize(path))) {
    console.error(`::error::${input} lists no changed paths; refusing to skip the release on unknown input.`);
    process.exit(1);
  }

  const { programChanged, programFiles, ignoredFiles } = classifyChangedPaths(paths);
  if (programChanged) {
    console.log(`Program files changed (${programFiles.length}):`);
    for (const path of programFiles) {
      console.log(`  ${path}`);
    }
    if (ignoredFiles.length > 0) {
      console.log(`Documentation and repository files also changed (${ignoredFiles.length}).`);
    }
  } else {
    console.log(`Only documentation and repository files changed (${ignoredFiles.length}); no installer build needed.`);
    for (const path of ignoredFiles) {
      console.log(`  ${path}`);
    }
  }
  writeOutput("program_changed", String(programChanged));
  process.stdout.write(`${JSON.stringify({ programChanged, programFiles, ignoredFiles })}\n`);
}

module.exports = { classifyChangedPaths, isProgramPath };

if (require.main === module) {
  main();
}
