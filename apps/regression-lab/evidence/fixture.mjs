import { readFileSync } from "node:fs";
import { delimiter, dirname } from "node:path";

export const sourcePath = "src/handle-payment.mjs";
export const testPath = "test/payment-succeeded.test.mjs";
const systemPath = "/usr/local/bin:/usr/bin:/bin";

export const environment = {
  PATH: [dirname(process.execPath), systemPath].join(delimiter),
  LANG: "C",
  LC_ALL: "C",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
};

function readInput(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
}

export function fixtureFiles(implementation, testVariant) {
  const baseline = readInput("./fixture/base/payment-succeeded.test.mjs.in");
  const addedTest = testVariant === "base"
    ? ""
    : `\n${readInput(`./fixture/${testVariant}/payment-succeeded.test.mjs.in`)}`;
  return {
    [sourcePath]: readInput(`./fixture/${implementation}/handle-payment.mjs`),
    [testPath]: baseline + addedTest,
  };
}

export function configFor(scenario, baseRef, headRef) {
  const config = JSON.parse(readInput(`./configs/${scenario}/config.json`));
  config.baseRef = baseRef;
  config.headRef = headRef;
  config.command.environment.PATH = environment.PATH;
  return config;
}
