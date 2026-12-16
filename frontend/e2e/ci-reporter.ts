import { mkdirSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import type { FullConfig, FullResult, Reporter, Suite, TestCase } from "@playwright/test/reporter";

const required = {
  E1: "e1-owner-session.spec.ts",
  E2: "e2-add-animal.spec.ts",
  E3: "e3-search-allergies.spec.ts",
  E4: "e4-medical-record.spec.ts",
  E5: "e5-vaccination.spec.ts",
};

// Playwright normally treats skipped tests and expected failures as successful runs.
export default class CiReporter implements Reporter {
  private tests: TestCase[] = [];

  onBegin(_config: FullConfig, suite: Suite) {
    this.tests = suite.allTests();
  }

  async onEnd(result: FullResult) {
    const cases = Object.entries(required).map(([id, file]) => {
      const matches = this.tests.filter(
        (test) => basename(test.location.file) === file && test.title.startsWith(`${id} – `),
      );
      if (matches.length !== 1) {
        return { id, file, status: matches.length ? "duplicate" : "missing" };
      }

      const [test] = matches;
      const [run] = test.results;
      if (!run) return { id, file, status: "not-run" };
      if (test.results.length !== 1) return { id, file, status: "multiple-attempts" };
      const status =
        run.status === "passed" && test.expectedStatus !== "passed"
          ? "unexpected-pass"
          : run.status;
      return { id, file, status, durationMs: run.duration };
    });

    const passed = cases.filter((entry) => entry.status === "passed").length;
    const complete = this.tests.length === cases.length && passed === cases.length;
    const status = result.status === "passed" && !complete ? "failed" : result.status;
    // Exclude raw errors, credentials, environment variables and browser state.
    const summary = {
      status,
      phase: this.tests.some((test) => test.results.length > 0) ? "tests" : "before-tests",
      durationMs: result.duration,
      discovered: this.tests.length,
      passed,
      cases,
    };
    mkdirSync("e2e/artifacts", { recursive: true });
    writeFileSync("e2e/artifacts/summary.json", JSON.stringify(summary, null, 2));
    console.log(
      `E2E: ${passed}/${cases.length} required tests passed (${this.tests.length} discovered)`,
    );
    return { status };
  }
}
