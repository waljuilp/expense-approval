(() => {
  "use strict";

  function initialStatus(amount) {
    return amount > 1000 ? "PENDING_MANAGER_APPROVAL" : "APPROVED";
  }

  function isSubmitted(expense) {
    return expense.status === "SUBMITTED" || expense.status === "PENDING_MANAGER_APPROVAL";
  }

  function loadExpenses(storage, key) {
    const raw = storage.getItem(key);
    const expenses = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(expenses)) throw new Error("Invalid expense data");
    const oldStatuses = { pending: "SUBMITTED", approved: "APPROVED", rejected: "REJECTED" };
    return expenses.map((expense) => {
      if (!expense || !Number.isFinite(expense.amount) || expense.amount <= 0) {
        throw new Error("Invalid saved expense amount");
      }
      const status = oldStatuses[expense.status] || expense.status;
      return {
        ...expense,
        status: status === "SUBMITTED" && expense.amount > 1000
          ? "PENDING_MANAGER_APPROVAL"
          : status,
      };
    });
  }

  function saveExpenses(storage, key, updated) {
    storage.setItem(key, JSON.stringify(updated));
    return updated;
  }

  function transitionExpenses(expenses, id, action) {
    const expense = expenses.find((item) => item.id === id);
    if (!expense) return null;
    if (action === "delete") return expenses.filter((item) => item.id !== id);
    if (!isSubmitted(expense) || (action !== "approve" && action !== "reject")) return null;
    const status = action === "approve" ? "APPROVED" : "REJECTED";
    return expenses.map((item) => item.id === id ? { ...item, status } : item);
  }

  function filterExpenses(expenses, filter) {
    return filter === "all" ? expenses : expenses.filter((expense) =>
      filter === "SUBMITTED" ? isSubmitted(expense) : expense.status === filter
    );
  }

  function submittedCount(expenses) {
    return expenses.filter(isSubmitted).length;
  }

  function approvedTotal(expenses) {
    return expenses
      .filter((expense) => expense.status === "APPROVED")
      .reduce((sum, expense) => sum + expense.amount, 0);
  }

  const logic = { initialStatus, isSubmitted, loadExpenses, saveExpenses, transitionExpenses, filterExpenses, submittedCount, approvedTotal };
  if (typeof module !== "undefined" && module.exports) module.exports = logic;
  else globalThis.ExpenseLogic = logic;
})();
