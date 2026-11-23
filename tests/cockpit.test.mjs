import test from "node:test";
import assert from "node:assert/strict";
import { bugSeverity, coverage, maturity, parseCriteria, parseDefects, parseRelease, parseUnitCoverage, unitRunStatus } from "../cockpit.mjs";

test("criterion traceability uses the report's aggregate result and leaves unmapped criteria unknown", () => {
  const requirement = "### AC-001\nText\n### AC-002\nText\n### AC-003\nText";
  const report = `## Traceability

| Requirement | Acceptance criterion | Test case | Result |
| --- | --- | --- | --- |
| REQ-001 | AC-001 | TC-001 | PASS |
| REQ-001 | AC-002 | TC-002, TC-009 | FAIL |

## Final decision
`;
  const rows = parseCriteria(requirement, report);
  assert.deepEqual(rows.map((row) => row.result), ["PASS", "FAIL", "UNKNOWN"]);
  assert.equal(rows[1].tests, "TC-002, TC-009");
  assert.deepEqual(coverage(rows), { total: 3, linked: 2, executed: 2, passed: 1 });
});

test("unknown release scope prevents a misleading readiness decision", () => {
  assert.equal(maturity({ scopeKnown: false, evidenceKnown: false, failed: true }), "Estynyt");
  assert.equal(maturity({ scopeKnown: true, evidenceKnown: true, failed: true }), "Ei valmis");
});

test("release placeholders and unchecked options are not decisions", () => {
  const template = "| Version / Commit | `[ENTER COMMIT SHA OR VERSION]` |\n- [ ] `RELEASE_APPROVED`\n**Approver:** `[NAME]`\n**Date:** `[DATE]`";
  assert.deepEqual(parseRelease(template, "QUALITY_GATE_PASSED / QUALITY_GATE_FAILED"), {
    version: null, gate: null, decision: null,
  });
  const completed = "| Version / Commit | `abc123` |\n- [x] `RELEASE_APPROVED`\n**Approver:** `Tester`\n**Date:** `2026-11-23`";
  assert.deepEqual(parseRelease(completed, "**Quality Gate decision:** `QUALITY_GATE_PASSED`"), {
    version: "abc123", gate: "QUALITY_GATE_PASSED", decision: "RELEASE_APPROVED",
  });
});

test("only explicit severity labels classify GitHub issues", () => {
  assert.equal(bugSeverity([{ name: "bug" }]), "unknown");
  assert.equal(bugSeverity([{ name: "severity: High" }]), "high");
  assert.equal(bugSeverity([{ name: "high-priority" }]), "unknown");
});

test("reported defects are read from the report without assuming their current issue status", () => {
  const report = "## Defects\n\n### DEFECT-001\n\n**Severity:** High\n\n**Description:** A problem\nspanning lines.\n\n**Expected:** Fixed.\n\n## Next\n";
  assert.deepEqual(parseDefects(report), [{ id: "DEFECT-001", severity: "High", description: "A problem spanning lines." }]);
});

test("unit run status rejects incomplete or contradictory results", () => {
  const pass = [{ status: "PASS" }];
  assert.equal(unitRunStatus({ status: "RUNNING", exitCode: null }, []), "RUNNING");
  assert.equal(unitRunStatus({ status: "PASS", exitCode: 0 }, pass), "PASS");
  assert.equal(unitRunStatus({ status: "FAIL", exitCode: 1 }, []), "FAIL");
  assert.throws(() => unitRunStatus({ status: "PASS", exitCode: 0 }, []));
  assert.throws(() => unitRunStatus({ status: "PASS", exitCode: 0 }, [{ status: "FAIL" }]));
  assert.throws(() => unitRunStatus({ status: "FAIL", exitCode: 0 }, pass));
});

test("unit coverage reports only valid measured values", () => {
  assert.deepEqual(parseUnitCoverage("ℹ expense-logic.js | 98.44 | 95.92 | 100.00 |"), { lines: 98.44, branches: 95.92 });
  assert.equal(parseUnitCoverage("no report"), null);
  assert.equal(parseUnitCoverage("expense-logic.js | 101 | 1 |"), null);
});
