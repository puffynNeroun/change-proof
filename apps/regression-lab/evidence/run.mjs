import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { configFor, environment, fixtureFiles, sourcePath, testPath } from "./fixture.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const checkout = resolve(here, "../../..");
const cli = join(checkout, "bin/change-proof.mjs");
const toolVersion = "0.1.0-beta.2";
const gitIdentity = {
  GIT_AUTHOR_NAME: "Change Proof Regression Lab",
  GIT_AUTHOR_EMAIL: "fixture@changeproof.invalid",
  GIT_COMMITTER_NAME: "Change Proof Regression Lab",
  GIT_COMMITTER_EMAIL: "fixture@changeproof.invalid",
};

const scenarios = [
  {
    id: "weak",
    stateC: "PASS",
    verdict: "NON_DISCRIMINATING_TESTS",
  },
  {
    id: "regression",
    stateC: "TEST_ASSERTION_FAILURE",
    verdict: "OBSERVED_TEST_DISCRIMINATION",
  },
];

function run(executable, args, cwd, env = environment) {
  const result = spawnSync(executable, args, {
    cwd, env, encoding: "utf8", timeout: 60_000, maxBuffer: 2 ** 20,
  });
  if (result.error) {
    const error = new Error(`${executable} ${args.join(" ")}: ${result.error.message}`, { cause: result.error });
    error.code = result.error.code;
    throw error;
  }
  if (result.status !== 0) {
    throw new Error(`${executable} ${args.join(" ")} exited with ${result.status ?? result.signal}\n${result.stderr}`);
  }
  return result.stdout;
}

function git(cwd, args, env) {
  return run("git", ["--no-pager", ...args], cwd, env);
}

function commit(repository, message, date) {
  git(repository, ["add", "--", sourcePath, testPath]);
  git(repository, ["commit", "-q", "-m", message], {
    ...environment,
    ...gitIdentity,
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  });
  return git(repository, ["rev-parse", "HEAD"]).trim();
}

function writeJson(path, data) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, { flag: "wx" });
}

function digests(root, paths) {
  return Object.fromEntries(paths.map((path) => [
    path, createHash("sha256").update(readFileSync(join(root, path))).digest("hex"),
  ]));
}

function verifyReport(report, config, scenario) {
  const { baseRef: base, headRef: head, classification } = config;
  assert.equal(report.toolVersion, toolVersion);
  assert.equal(report.expectationProvenance, null);
  assert.equal(report.repository.baseCommitId, base);
  assert.equal(report.repository.headCommitId, head);
  assert.deepEqual(report.repository.changedPaths, [sourcePath, testPath]);
  const { stateA, stateB, stateC } = report.states;
  assert.equal(stateA.commitId, base);
  assert.equal(stateB.commitId, head);
  assert.equal(stateC.commitId, base);
  assert.deepEqual(
    [stateA.outcome, stateB.outcome, stateC.outcome],
    ["PASS", "PASS", scenario.stateC],
  );
  assert.deepEqual([stateA.summary.tests, stateB.summary.tests, stateC.summary.tests], [1, 2, 2]);
  for (const state of [stateA, stateB, stateC]) {
    assert.equal(state.tapVersionPresent, true);
    assert.equal(state.invalidFailure, false);
  }
  const expectedFailures = scenario.stateC === "PASS" ? [] : classification.stateC.expectedFailures;
  assert.deepEqual(stateC.failedSubtests, expectedFailures.map(({ testName }) => testName));
  assert.equal(stateC.testExecuted, true);
  assert.equal(stateC.assertionObserved, expectedFailures.length > 0);
  assert.equal(report.boundary.valid, true);
  assert.equal(report.boundary.basedOnBase, true);
  assert.equal(report.boundary.selectedPathsMatchHead, true);
  assert.equal(report.boundary.unchangedPathsMatchBase, true);
  assert.deepEqual(report.boundary.resultingChangedPaths, [testPath]);
  assert.deepEqual(report.envelope.materializedPaths, [testPath]);
  assert.deepEqual(report.envelope.excludedChangedPaths, [sourcePath]);
  assert.equal(report.envelope.stateCBlobIds[sourcePath], report.envelope.baseBlobIds[sourcePath]);
  assert.notEqual(report.envelope.stateCBlobIds[sourcePath], report.envelope.headBlobIds[sourcePath]);
  assert.equal(report.envelope.stateCBlobIds[testPath], report.envelope.headBlobIds[testPath]);
  assert.equal(report.workspace.ownershipValidated, true);
  assert.equal(report.workspace.workspaceRemoved, true);
  assert.equal(report.workspace.cleanupCompleted, true);
  assert.equal(report.workspace.resourcesNotRemoved, 0);
  assert.equal(report.workspace.worktreesRemoved, report.workspace.worktreesCreated);
  assert.equal(report.verdict, scenario.verdict);
}

function writeFixture(repository, implementation, tests) {
  for (const [path, contents] of Object.entries(fixtureFiles(implementation, tests))) {
    writeFileSync(join(repository, path), contents);
  }
}

function exportDiff(repository, base, head, path, destination) {
  const diff = git(repository, [
    "diff", "--no-ext-diff", "--no-textconv", "--no-color", "--full-index",
    "--src-prefix=a/", "--dst-prefix=b/", base, head, "--", path,
  ]);
  assert.ok(diff.length > 0, `Missing Git diff for ${path}`);
  writeFileSync(destination, diff, { flag: "wx" });
}

function main(args) {
  const prepareOnly = args[0] === "--prepare";
  const paths = prepareOnly ? args.slice(1) : args;
  assert.ok(paths.length <= 1 && !paths[0]?.startsWith("-"), "Usage: node run.mjs [--prepare] [new-run-directory]");
  assert.ok(Number(process.versions.node.split(".")[0]) >= 24, "Node.js 24 or newer is required");
  const gitVersion = git(checkout, ["--version"]).trim();
  const productionPaths = ["bin", "src", "package.json"];
  function productionStatus() {
    return git(checkout, ["status", "--porcelain=v1", "--untracked-files=all", "--", ...productionPaths]);
  }
  assert.equal(productionStatus(), "", "The production CLI paths must match the checked-out commit");
  const sourceCommit = git(checkout, ["rev-parse", "HEAD"]).trim();
  const [binTree, srcTree, packageBlob] = git(checkout, [
    "rev-parse", `${sourceCommit}:bin`, `${sourceCommit}:src`, `${sourceCommit}:package.json`,
  ]).trim().split("\n");
  assert.equal(run(process.execPath, [cli, "--version"], checkout).trim(), toolVersion);

  const outputRoot = paths.length === 1
    ? resolve(paths[0])
    : mkdtempSync(join(tmpdir(), "change-proof-regression-lab-"));
  if (paths.length === 1) mkdirSync(outputRoot, { mode: 0o700 });
  const root = realpathSync(outputRoot);
  console.log(`Run directory: ${root}`);
  const repository = join(root, "repository");
  const temp = join(root, "temp");
  const evidence = join(root, "evidence");
  mkdirSync(join(repository, "src"), { recursive: true });
  mkdirSync(join(repository, "test"));
  mkdirSync(temp);
  mkdirSync(evidence);
  git(repository, ["init", "-q", "--template=", "--object-format=sha1", "--initial-branch=fixture"]);
  git(repository, ["config", "core.autocrlf", "false"]);

  writeFixture(repository, "base", "base");
  const base = commit(repository, "base: accept payments and append orders", "2026-01-01T00:00:00Z");

  const runs = scenarios.map((scenario) => {
    git(repository, ["switch", "--quiet", "--create", scenario.id, base]);
    writeFixture(repository, "head", scenario.id);
    const head = commit(repository, `head: guard duplicate payments with ${scenario.id} test`, "2026-01-02T00:00:00Z");
    const directory = join(evidence, scenario.id);
    mkdirSync(directory);
    const config = configFor(scenario.id, base, head);
    writeJson(join(directory, "config.json"), config);
    exportDiff(repository, base, head, sourcePath, join(directory, "implementation.diff"));
    exportDiff(repository, base, head, testPath, join(directory, "test.diff"));
    return { scenario, config, directory };
  });
  if (prepareOnly) {
    console.log("PREPARED: exact fixture commits, diffs, and configs. Execute each config with Change Proof.");
    return;
  }

  function fixtureSnapshot() {
    return [
      git(repository, ["rev-parse", "HEAD"]),
      git(repository, ["status", "--porcelain=v1", "--untracked-files=all"]),
      git(repository, ["worktree", "list", "--porcelain"]),
      git(repository, ["for-each-ref"]),
    ];
  }
  const before = fixtureSnapshot();
  const experiments = runs.map(({ scenario, config, directory }) => {
    const summary = run(process.execPath, [cli, "run", "--config", join(directory, "config.json")], checkout);
    const report = JSON.parse(readFileSync(join(directory, "report.json"), "utf8"));
    verifyReport(report, config, scenario);
    assert.match(summary, /^boundary=VALID$/m);
    assert.match(summary, /^cleanup=VERIFIED$/m);
    assert.deepEqual(readdirSync(temp), []);
    assert.deepEqual(fixtureSnapshot(), before);
    console.log(`${scenario.id}: ${report.verdict}`);
    return {
      id: scenario.id,
      baseCommit: base,
      headCommit: config.headRef,
      cliExitCode: 0,
      verdict: report.verdict,
      artifactsSha256: digests(evidence, [
        "config.json", "implementation.diff", "test.diff", "report.json", "report.md",
      ].map((name) => `${scenario.id}/${name}`)),
    };
  });
  assert.equal(productionStatus(), "");
  assert.equal(git(checkout, ["rev-parse", "HEAD"]).trim(), sourceCommit);

  writeJson(join(evidence, "manifest.json"), {
    schemaVersion: 1,
    experiment: "duplicate-payment-delivery",
    status: "VERIFIED",
    tool: {
      package: "@changeproof/cli",
      version: toolVersion,
      entrypoint: "bin/change-proof.mjs",
      invocation: "node bin/change-proof.mjs run --config <config>",
      sourceCommit,
      binTree,
      srcTree,
      packageBlob,
    },
    runtime: { node: process.version, git: gitVersion, platform: process.platform, arch: process.arch },
    expectationMode: "manual preregistration (config schema 0.1)",
    sourceRoot: "apps/regression-lab/evidence",
    inputsSha256: digests(here, [
      "run.mjs",
      "fixture.mjs",
      "configs/weak/config.json",
      "configs/regression/config.json",
      "fixture/base/handle-payment.mjs",
      "fixture/base/payment-succeeded.test.mjs.in",
      "fixture/head/handle-payment.mjs",
      "fixture/weak/payment-succeeded.test.mjs.in",
      "fixture/regression/payment-succeeded.test.mjs.in",
    ]),
    experiments,
  });
  console.log(`VERIFIED: ${join(evidence, "manifest.json")}`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  const blocked = ["EACCES", "EPERM", "EROFS"].includes(error.code);
  console.error(`${blocked ? "BLOCKED" : "FAILED"}: ${error.message}`);
  process.exitCode = blocked ? 3 : 1;
}
