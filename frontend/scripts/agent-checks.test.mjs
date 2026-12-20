import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "./agent-checks.mjs";

const file = "sample.spec.tsx";
for (const [rule, bad, good] of [
  [
    "A1",
    ["try {} catch {}", "try {} catch (e) { /* ignored */ }"],
    "try {} catch (e) { throw e; }",
  ],
  [
    "A2",
    ['function f() { throw new Error("Not implemented"); }', "const f = () => { /* TODO */ }"],
    'function f() { throw new Error("Invalid date"); }',
  ],
  [
    "A3",
    [
      "test.skip",
      "it.only",
      "describe.skip",
      "test.describe.only",
      "test.fixme",
      "test.todo",
      "xit",
      "xdescribe",
      "test.only",
    ].map((call) => call + '("case", fn)'),
    'test("it.skip()", fn); data.only(); // test.skip()',
  ],
]) {
  test(rule + " reports the offending line and accepts valid code", () => {
    for (const source of bad) {
      assert.deepEqual(inspect(file, "\n" + source), [{ rule, file, line: 2 }]);
    }
    assert.deepEqual(inspect(file, good), []);
  });
}

test("A3 ignores non-test modules", () => {
  assert.deepEqual(inspect("src/filter.js", "test.only()"), []);
});
