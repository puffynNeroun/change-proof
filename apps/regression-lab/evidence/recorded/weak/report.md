# Change Proof Evidence Report

## Verdict

**NON_DISCRIMINATING_TESTS**

## Reasons

- The selected head test also passed against the exact base implementation.

## Expectation Provenance

- Mode: manual preregistration.
- Runtime provenance verification: not applicable.

## Immutable Repository States

- Base: `"0dfbbd8706714556d5a1d56a4846f2644f5f437a"`
- Head: `"ca452f4d2ab07fe5728eafc710df886a4672c6b0"`

## Command

```json
{
  "executable": "node",
  "arguments": [
    "--test",
    "--test-reporter=tap",
    "test/payment-succeeded.test.mjs"
  ],
  "workingDirectory": "."
}
```

## Requested Included Paths

- `"test/payment-succeeded.test.mjs"`

## Excluded Changed Paths

- `"src/handle-payment.mjs"`

## States

### State A

- Outcome: `"PASS"`
- Commit: `"0dfbbd8706714556d5a1d56a4846f2644f5f437a"`
- Classifier reason: `"NODE_TEST_PASS"`
- Summary: tests=1, pass=1, fail=0, cancelled=0, skipped=0, todo=0.

### State B

- Outcome: `"PASS"`
- Commit: `"ca452f4d2ab07fe5728eafc710df886a4672c6b0"`
- Classifier reason: `"NODE_TEST_PASS"`
- Summary: tests=2, pass=2, fail=0, cancelled=0, skipped=0, todo=0.

### State C

- Outcome: `"PASS"`
- Commit: `"0dfbbd8706714556d5a1d56a4846f2644f5f437a"`
- Classifier reason: `"NODE_TEST_PASS"`
- Summary: tests=2, pass=2, fail=0, cancelled=0, skipped=0, todo=0.

## Boundary

- Result: VALID.
- Based on exact base: yes.
- Selected paths match head: yes.
- Unchanged paths match base: yes.

## Cleanup

- Result: VERIFIED.
- Workspace removed: yes.
- Worktrees created: 3.
- Worktrees removed: 3.

## Limitations

- Only explicitly selected paths were evaluated.
- The result does not prove implementation correctness.
- Worktrees provide state isolation but not a security sandbox.
- Trusted local repository code was executed.
- Dependencies were not discovered automatically.
- Relevant tests were not discovered automatically.

## Warnings

- None.
