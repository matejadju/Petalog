import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const testCall =
  /^(?:[xf](?:it|test|describe)|(?:test|it|describe|suite)(?:\.(?:describe|concurrent|serial|parallel|each))*\.(?:skip|only|todo|fixme))$/;

export function inspect(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const testing = /(?:^|\/)(?:__tests__|tests?|e2e)\/|\.(?:spec|test)\./.test(file);
  const findings = [];

  function report(rule, node) {
    const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    findings.push({ rule, file, line: line + 1 });
  }

  function visit(node) {
    if (ts.isCatchClause(node) && node.block.statements.every(ts.isEmptyStatement)) {
      report("A1", node);
    }
    if (ts.isBlock(node) && ts.isFunctionLike(node.parent)) {
      const [first, ...rest] = node.statements;
      if (!first && /\b(?:TODO|FIXME|TBD)\b/i.test(node.getText(tree))) {
        report("A2", node);
      }
      if (first && !rest.length && ts.isThrowStatement(first)) {
        const error = first.expression;
        if (
          (ts.isNewExpression(error) || ts.isCallExpression(error)) &&
          error.expression.getText(tree) === "Error"
        ) {
          const message = error.arguments?.[0];
          if (
            message &&
            ts.isStringLiteralLike(message) &&
            /^(?:(?:method |function )?not implemented(?: yet)?|todo|tbd)[.!]?$/i.test(
              message.text.trim(),
            )
          ) {
            report("A2", first);
          }
        }
      }
    }
    if (testing && ts.isCallExpression(node)) {
      const parts = [];
      let target = node.expression;
      while (ts.isPropertyAccessExpression(target)) {
        parts.unshift(target.name.text);
        target = target.expression;
      }
      if (ts.isIdentifier(target) && testCall.test([target.text, ...parts].join("."))) {
        report("A3", node);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  const args = base
    ? ["diff", "-M", "--name-only", "--diff-filter=ACMRT", "-z", base + "...HEAD"]
    : ["ls-files", "-z"];
  const files = execFileSync("git", args, { encoding: "utf8" })
    .split("\0")
    .filter((file) => /\.[cm]?[jt]sx?$/.test(file))
    .filter(
      (file) =>
        !/(^|\/)(node_modules|dist|build|coverage|generated|\.prisma|artifacts|playwright-report|test-results)\/|\.generated\./.test(
          file,
        ),
    )
    .filter((file) => lstatSync(file).isFile());
  const findings = files.flatMap((file) => inspect(file, readFileSync(file, "utf8")));
  process.stdout.write(JSON.stringify({ scanned: files.length, findings }, null, 2) + "\n");
  if (findings.length) process.exitCode = 1;
}
