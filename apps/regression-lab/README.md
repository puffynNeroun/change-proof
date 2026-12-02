# Change Proof — Regression Lab

Interactive engineering case study for Change Proof 0.1.0-beta.2. A sequential, in-memory duplicate-payment fixture illustrates how a weak test can pass before and after a fix, while a regression test detects the original behavioral difference.

## Preview

From the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory apps/regression-lab
```

Open http://127.0.0.1:4173/. The browser executes the fixture, not the CLI. The recorded evidence is a byte-identical public subset of run 1; five local runs produced ten experiments. See `evidence/recorded/manifest.json` for source commit, input hashes, and artifact hashes.

## Reproduce

Use the compatible production CLI checkout (source commit `77102702220dc918193f31f02632bd3a06bafddd`), Linux/WSL, Git, and Node.js 24+; no new runtime dependencies are needed. From the repository root:

```sh
node --test apps/regression-lab/evidence/fixture.test.mjs
node apps/regression-lab/evidence/run.mjs
```

The runner creates a temporary synthetic Git repository and writes fresh reports there. It does not publish or modify the production engine. The synthetic commit dates are part of a deterministic fixture, not a claim about real development dates. The recorded reports remain unchanged.

## Browser QA

From this app directory, with an existing Playwright installation and Chromium:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome node qa/browser.cjs .
```

The test starts an ephemeral loopback server, checks the four-step replay, Back, Reset, keyboard, details, downloads, layout and errors. It does not install packages.

## Scope

This is not a live payment integration, concurrency-safe idempotency implementation, security sandbox, or proof of overall software correctness. Only the selected regression test and exact revision boundary are evaluated. The static site has no third-party runtime dependencies. Source: https://github.com/puffynNeroun/change-proof
