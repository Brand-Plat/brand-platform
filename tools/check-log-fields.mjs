#!/usr/bin/env node
// Personal data never reaches logs or errors (AGENTS.md; R-SEC-010, R-SEC-011; gate G-075).
//
//   node tools/check-log-fields.mjs [--root DIR]
//
// It reads every source file under apps/ and packages/ (tests and fixtures excluded) with the TypeScript compiler
// and looks at the arguments of each log call (console.*, and .trace/.debug/.info/.warn/.error/.fatal/.log on a
// receiver whose name ends in "log" or "logger") and each `new <Something>Error(...)`. An argument fails when it
// carries:
//   - a value named for personal data or a secret, such as phone, email, address, otp or token, read as a variable
//     or a property (`user.phone`, `{ phone }`, `${otp}`);
//   - a whole request, body, row, user or customer object, or a spread of anything, instead of named fields.
// Named, safe fields such as `order.id` or `{ orderId }` pass. A string literal never fails: the rule is about
// values. Exit status 1 lists every finding.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const SENSITIVE = /^(?:phone|phoneNumber|msisdn|mobile|email|emailAddress|address|street|firstName|lastName|fullName|customerName|password|passcode|otp|otpCode|pin|token|accessToken|refreshToken|sessionToken|secret|apiKey|deviceId|faydaId|nationalId|giftCardCode|cardNumber|iban)$/i;
export const WHOLE = /^(?:req|request|body|row|rows|record|user|customer|profile|session|payload|headers)$/;
const LOG_METHOD = /^(?:trace|debug|info|warn|error|fatal|log)$/;
const LOGGER = /(?:^|[a-z])(?:log|logger)$/i;
const SOURCE = /\.(?:ts|tsx|mts|cts)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'generated', '__tests__', 'tests', 'test', 'fixtures']);
const TEST_FILE = /\.(?:test|spec)\.[cm]?tsx?$/;

function isLogCall(node) {
  const callee = node.expression;
  if (!ts.isPropertyAccessExpression(callee) || !LOG_METHOD.test(callee.name.text)) return false;
  const receiver = callee.expression;
  const name = ts.isIdentifier(receiver) ? receiver.text : ts.isPropertyAccessExpression(receiver) ? receiver.name.text : '';
  return name === 'console' || LOGGER.test(name);
}

function isErrorConstruction(node) {
  return ts.isNewExpression(node) && ts.isIdentifier(node.expression) && /Error$/.test(node.expression.text);
}

/** What in one argument is personal data or a whole object, as short descriptions. */
export function leaks(argument) {
  const found = [];
  const visit = (node) => {
    if (ts.isSpreadElement(node) || ts.isSpreadAssignment(node)) {
      found.push(`a spread of ${node.expression.getText()}`);
      return;
    }
    if (ts.isShorthandPropertyAssignment(node)) {
      if (SENSITIVE.test(node.name.text)) found.push(node.name.text);
      else if (WHOLE.test(node.name.text)) found.push(`the whole ${node.name.text}`);
      return;
    }
    if (ts.isPropertyAssignment(node)) {
      if (ts.isIdentifier(node.name) && SENSITIVE.test(node.name.text)) found.push(node.name.text);
      visit(node.initializer);
      return;
    }
    if (ts.isPropertyAccessExpression(node)) {
      const name = node.name.text;
      if (name === 'length') return;
      if (SENSITIVE.test(name)) found.push(node.getText());
      else if (name === 'body' || name === 'headers') found.push(`the whole ${node.getText()}`);
      return;
    }
    if (ts.isElementAccessExpression(node)) {
      if (ts.isStringLiteral(node.argumentExpression) && SENSITIVE.test(node.argumentExpression.text)) found.push(node.getText());
      return;
    }
    if (ts.isIdentifier(node)) {
      if (SENSITIVE.test(node.text)) found.push(node.text);
      else if (WHOLE.test(node.text)) found.push(`the whole ${node.text}`);
      return;
    }
    if (ts.isCallExpression(node)) {
      // a call's own arguments are what the value is made from: String(phone) still logs the phone
      for (const a of node.arguments) visit(a);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(argument);
  return found;
}

/** Findings in one file's text: [{ line, what }]. */
export function scan(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const findings = [];
  const visit = (node) => {
    const call = ts.isCallExpression(node) && isLogCall(node);
    if (call || isErrorConstruction(node)) {
      for (const argument of node.arguments ?? []) {
        for (const what of leaks(argument)) {
          const { line } = source.getLineAndCharacterOfPosition(argument.getStart());
          findings.push({ line: line + 1, what: `${call ? 'a log call' : 'an error'} carries ${what}` });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return findings;
}

function sourceFiles(root) {
  const files = [];
  const walk = (rel) => {
    for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walk(`${rel}/${entry.name}`);
      } else if (SOURCE.test(entry.name) && !entry.name.endsWith('.d.ts') && !TEST_FILE.test(entry.name)) files.push(`${rel}/${entry.name}`);
    }
  };
  for (const top of ['apps', 'packages']) if (existsSync(path.join(root, top))) walk(top);
  return files.sort();
}

/** Every finding in a repository: ['file:line: what']. */
export function check(root) {
  const out = [];
  for (const file of sourceFiles(root)) {
    for (const f of scan(readFileSync(path.join(root, file), 'utf8'), file)) out.push(`${file}:${f.line}: ${f.what}`);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--root');
  const root = at > 0 ? path.resolve(process.argv[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const found = check(root);
  for (const f of found) console.error(`ERROR ${f}; log and throw named, non-personal fields`);
  console.log(found.length ? `log fields: ${found.length} finding(s)` : 'log fields: OK');
  process.exit(found.length ? 1 : 0);
}
