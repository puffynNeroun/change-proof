import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadChangeProofConfig } from "../../../src/cli/load-config.mjs";
import { fixtureFiles, configFor, sourcePath, testPath } from "./fixture.mjs";
import { handlePaymentSucceeded as base } from "./fixture/base/handle-payment.mjs";
import { handlePaymentSucceeded as head } from "./fixture/head/handle-payment.mjs";

const event = { id: "evt_payment_001", type: "payment.succeeded" };

test("the same duplicate deliveries are accepted and leave two BASE orders or one HEAD order", () => {
  for (const [handler, expected] of [[base, 2], [head, 1]]) {
    const orders = [];
    assert.deepEqual(handler(event, orders), { accepted: true });
    assert.deepEqual(orders, [{ paymentEventId: event.id }]);
    assert.deepEqual(handler(event, orders), { accepted: true });
    assert.deepEqual(orders, Array.from({ length: expected }, () => ({ paymentEventId: event.id })));
  }
});

test("HEAD creates separate orders for distinct payment event IDs", () => {
  const otherEvent = { ...event, id: "evt_payment_002" };
  const orders = [];
  head(event, orders);
  head(otherEvent, orders);
  head(event, orders);
  assert.deepEqual(orders.map(({ paymentEventId }) => paymentEventId), [event.id, otherEvent.id]);
});

test("both variants preserve the baseline test and share the same implementation change", () => {
  const baseline = fixtureFiles("base", "base");
  const weak = fixtureFiles("head", "weak");
  const regression = fixtureFiles("head", "regression");
  assert.deepEqual(Object.keys(baseline), [sourcePath, testPath]);
  assert.equal(weak[sourcePath], regression[sourcePath]);
  assert.notEqual(baseline[sourcePath], regression[sourcePath]);
  assert.ok(weak[testPath].startsWith(baseline[testPath]));
  assert.ok(regression[testPath].startsWith(baseline[testPath]));
  assert.notEqual(weak[testPath], regression[testPath]);
});

test("the production config loader accepts both manual preregistrations", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "regression-lab-config-test-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "temp"));
  await mkdir(join(root, "repository"));
  const baseRef = "a".repeat(40);
  const headRef = "b".repeat(40);
  for (const scenario of ["weak", "regression"]) {
    const target = join(root, "evidence", scenario);
    await mkdir(target, { recursive: true });
    const file = join(target, "config.json");
    await writeFile(file, JSON.stringify(configFor(scenario, baseRef, headRef)));
    const { orchestratorInput, outputDirectory } = await loadChangeProofConfig(file);
    const { classification, command, envelope } = orchestratorInput;
    assert.equal(orchestratorInput.repositoryRoot, join(root, "repository"));
    assert.equal(orchestratorInput.temporaryParentDirectory, join(root, "temp"));
    assert.equal(outputDirectory, target);
    assert.equal(orchestratorInput.baseRef, baseRef);
    assert.equal(orchestratorInput.headRef, headRef);
    assert.deepEqual(command.arguments, ["--test", "--test-reporter=tap", testPath]);
    assert.deepEqual(envelope.includedPaths, [testPath]);
    assert.deepEqual([
      classification.stateA.expectedTestCount,
      classification.stateB.expectedTestCount,
      classification.stateC.expectedTestCount,
    ], [1, 2, 2]);
    const [failure] = classification.stateC.expectedFailures;
    assert.equal(classification.stateC.expectedFailures.length, 1);
    assert.ok(fixtureFiles("head", scenario)[testPath].includes(failure.testName));
    assert.ok(fixtureFiles("head", scenario)[testPath].includes(failure.outputIncludes[0]));
  }
});
