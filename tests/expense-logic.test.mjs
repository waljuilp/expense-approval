import test from "node:test";
import assert from "node:assert/strict";
import logic from "../expense-logic.js";

const expense = (id, amount, status) => ({ id, amount, status });
const storage = (value) => ({
  getItem: () => value,
  setItem(key, next) { this.key = key; this.value = next; },
});

test("REQ-001 routes amounts at and above the approval boundary", () => {
  assert.equal(logic.initialStatus(999.99), "APPROVED");
  assert.equal(logic.initialStatus(1000), "APPROVED");
  assert.equal(logic.initialStatus(1000.01), "PENDING_MANAGER_APPROVAL");
});

test("pending expenses transition without changing original data; decided expenses cannot transition", () => {
  const expenses = [
    expense("ordinary", 4, "SUBMITTED"),
    expense("manager", 1001, "PENDING_MANAGER_APPROVAL"),
    expense("decided", 9, "APPROVED"),
  ];
  assert.equal(logic.transitionExpenses(expenses, "ordinary", "approve")[0].status, "APPROVED");
  assert.equal(logic.transitionExpenses(expenses, "manager", "reject")[1].status, "REJECTED");
  assert.equal(logic.transitionExpenses(expenses, "manager", "approve")[1].status, "APPROVED");
  assert.equal(expenses[1].status, "PENDING_MANAGER_APPROVAL");
  assert.equal(logic.transitionExpenses(expenses, "decided", "reject"), null);
  assert.equal(logic.transitionExpenses(expenses, "manager", "invalid"), null);
  assert.equal(logic.transitionExpenses(expenses, "missing", "approve"), null);
  assert.deepEqual(logic.transitionExpenses(expenses, "decided", "delete"), expenses.slice(0, 2));
});

test("legacy data preserves decisions and normalizes pending expenses without writing", () => {
  const values = [
    expense("low", 1000, "pending"),
    expense("high", 1000.01, "pending"),
    expense("approved", 3000, "approved"),
    expense("rejected", 3000, "rejected"),
  ];
  const store = storage(JSON.stringify(values));
  const result = logic.loadExpenses(store, "expenses");
  assert.deepEqual(result.map((item) => item.status), ["SUBMITTED", "PENDING_MANAGER_APPROVAL", "APPROVED", "REJECTED"]);
  assert.equal(store.value, undefined);
  assert.deepEqual(logic.loadExpenses(storage(null), "expenses"), []);
});

test("invalid saved data and failed reads do not write to storage", () => {
  for (const raw of ["{", "{}", '[{"amount":"5"}]', '[{"amount":0}]', "[null]"]) {
    const store = storage(raw);
    assert.throws(() => logic.loadExpenses(store, "expenses"));
    assert.equal(store.value, undefined);
  }
  assert.throws(() => logic.loadExpenses({ getItem() { throw new Error("read failed"); } }, "expenses"), /read failed/);
});

test("writes propagate failures without modifying the original expenses", () => {
  const current = [expense("one", 10, "SUBMITTED")];
  const updated = logic.transitionExpenses(current, "one", "approve");
  const failingStore = { setItem() { throw new Error("quota exceeded"); } };
  assert.throws(() => logic.saveExpenses(failingStore, "expenses", updated), /quota exceeded/);
  assert.equal(current[0].status, "SUBMITTED");
  const store = storage(null);
  assert.equal(logic.saveExpenses(store, "expenses", updated), updated);
  assert.deepEqual(JSON.parse(store.value), updated);
  assert.equal(store.key, "expenses");
});

test("filters and summaries use the correct statuses, including empty lists", () => {
  const expenses = [
    expense("one", 5, "SUBMITTED"),
    expense("two", 1001, "PENDING_MANAGER_APPROVAL"),
    expense("three", 10, "APPROVED"),
    expense("four", 20, "APPROVED"),
    expense("five", 50, "REJECTED"),
  ];
  assert.deepEqual(logic.filterExpenses(expenses, "all"), expenses);
  assert.deepEqual(logic.filterExpenses(expenses, "SUBMITTED"), expenses.slice(0, 2));
  assert.deepEqual(logic.filterExpenses(expenses, "APPROVED"), expenses.slice(2, 4));
  assert.deepEqual(logic.filterExpenses(expenses, "REJECTED"), expenses.slice(4));
  assert.equal(logic.submittedCount(expenses), 2);
  assert.equal(logic.approvedTotal(expenses), 30);
  assert.deepEqual(logic.filterExpenses([], "SUBMITTED"), []);
  assert.equal(logic.submittedCount([]), 0);
  assert.equal(logic.approvedTotal([]), 0);
});
