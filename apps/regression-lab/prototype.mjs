import { handlePaymentSucceeded as handleBase } from "./evidence/fixture/base/handle-payment.mjs";
import { handlePaymentSucceeded as handleHead } from "./evidence/fixture/head/handle-payment.mjs";

const event = Object.freeze({ id: "evt_payment_001", type: "payment.succeeded" });
const phases = ["ready", "first", "duplicate", "weak", "regression"];
const actions = ["Send first event", "Send duplicate", "Check weak test", "Check regression", "Sequence complete"];
const machine = document.querySelector("#machine");
const deliveryCount = document.querySelector("#deliveries");
const announcement = document.querySelector("#announcement");
const next = document.querySelector("#next");
const previous = document.querySelector("#previous");
const reset = document.querySelector("#reset");
const steps = [...document.querySelectorAll(".steps li")];

const lanes = [handleBase, handleHead].map((handler, index) => {
  const selector = index === 0 ? "base" : "head";
  const root = machine.querySelector(`[data-lane="${selector}"]`);
  return {
    handler,
    root,
    count: root.querySelector("[data-count]"),
    unit: root.querySelector("[data-unit]"),
    receipts: [...root.querySelectorAll("[data-order]")],
    status: root.querySelector("[data-gate-status]"),
  };
});

function findCheck(name) {
  return {
    row: document.querySelector(`#${name}-check`),
    cells: ["base", "head"].map((side) => document.querySelector(`[data-${name}-${side}]`)),
    summary: document.querySelector(`[data-${name}-summary]`),
  };
}

const weak = findCheck("weak");
const regression = findCheck("regression");
const gates = {
  ready: "Awaiting event",
  pass: "Event passed",
  leak: "Duplicate passed",
  blocked: "Duplicate blocked",
};
const orderUnit = (count) => count === 1 ? "order" : "orders";

// The overview explains the comparison before the visitor starts the replay.
let step = -1;

function deliver(handler, count) {
  const orders = [];
  let accepted = true;
  let createsOrder = false;
  for (let index = 0; index < count; index += 1) {
    const priorCount = orders.length;
    const response = handler(event, orders);
    accepted = accepted && response.accepted === true;
    createsOrder = orders.length > priorCount;
  }
  return { count: orders.length, accepted, createsOrder };
}

function renderLane(lane, deliveries, outcome) {
  const gate = deliveries === 0 ? "ready"
    : deliveries === 1 ? "pass"
      : outcome.createsOrder ? "leak" : "blocked";
  lane.root.dataset.gate = gate;
  lane.status.textContent = gates[gate];
  lane.count.textContent = outcome.count;
  lane.unit.textContent = orderUnit(outcome.count);
  lane.receipts.forEach((receipt, index) => { receipt.hidden = index >= outcome.count; });
}

function updateCheck(check, results, revealed, active, summary) {
  check.row.classList.toggle("is-active", active);
  check.cells.forEach((cell, index) => {
    const pass = results[index];
    cell.dataset.result = revealed ? (pass ? "pass" : "fail") : "pending";
    cell.textContent = revealed ? (pass ? "Pass" : "Fail") : "—";
  });
  check.summary.textContent = revealed ? summary : "Pending";
}

function render(animate = false) {
  const overview = step === -1;
  const deliveries = overview ? 2 : Math.min(step, 2);
  const outcomes = lanes.map(({ handler }) => deliver(handler, deliveries));
  const acceptResults = outcomes.map(({ accepted }) => accepted);
  const countResults = outcomes.map(({ count }) => count === 1);

  machine.dataset.phase = overview ? "preview" : phases[step];
  machine.classList.remove("is-delivering");
  lanes.forEach((lane, index) => renderLane(lane, deliveries, outcomes[index]));
  if (animate) {
    // Restart the travel animation even when the preceding delivery is still moving.
    void machine.offsetWidth;
    machine.classList.add("is-delivering");
  }

  deliveryCount.textContent = `×${deliveries} ${deliveries === 1 ? "delivery" : "deliveries"}`;
  updateCheck(weak, acceptResults, overview || step >= 3, step === 3,
    acceptResults.every(Boolean) ? "Misses duplicate" : "Acceptance differs");
  updateCheck(regression, countResults, overview || step >= 4, step === 4,
    !countResults[0] && countResults[1] ? "Catches duplicate" : "Compare order counts");

  steps.forEach((item, index) => {
    const active = index + 1 === step;
    item.classList.toggle("is-complete", index + 1 < step);
    if (active) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });

  next.textContent = actions[Math.max(step, 0)];
  if (step === 4 && document.activeElement === next) reset.focus();
  if (step <= 0 && document.activeElement === previous) next.focus();
  next.disabled = step === 4;
  previous.disabled = step <= 0;

  if (!overview) {
    const [base, head] = outcomes;
    const active = step === 0 ? "Replay reset." : `Step ${step} of 4. ${steps[step - 1].lastChild.textContent.trim()}.`;
    const test = step === 3
      ? ` Weak test: BASE ${acceptResults[0] ? "passes" : "fails"}, HEAD ${acceptResults[1] ? "passes" : "fails"}.`
      : step === 4
        ? ` Regression test: BASE ${countResults[0] ? "passes" : "fails"}, HEAD ${countResults[1] ? "passes" : "fails"}.`
        : "";
    announcement.textContent = `${active} BASE: ${base.count} ${orderUnit(base.count)}. HEAD: ${head.count} ${orderUnit(head.count)}.${test}`;
  }
}

next.addEventListener("click", () => {
  step = Math.max(0, step) + 1;
  render(step === 1 || step === 2);
});

previous.addEventListener("click", () => {
  step -= 1;
  render();
});

reset.addEventListener("click", () => {
  step = 0;
  render();
  next.focus();
});

render();
