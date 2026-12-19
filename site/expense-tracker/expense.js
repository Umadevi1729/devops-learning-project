const categories = [
  { id: "groceries", label: "Groceries", mark: "G" },
  { id: "dining", label: "Dining", mark: "D" },
  { id: "transport", label: "Transport", mark: "T" },
  { id: "bills", label: "Bills", mark: "B" },
  { id: "shopping", label: "Shopping", mark: "S" },
  { id: "health", label: "Health", mark: "H" },
  { id: "other", label: "Other", mark: "O" }
];

const storageKey = "ledger-expenses-v1";
const currencyLocales = { INR: "en-IN", USD: "en-US", EUR: "de-DE", GBP: "en-GB", CAD: "en-CA", AUD: "en-AU" };
const currencySymbols = { INR: "₹", USD: "$", EUR: "€", GBP: "£", CAD: "$", AUD: "$" };
const today = new Date();
today.setHours(0, 0, 0, 0);

const elements = {
  monthLabel: document.getElementById("month-label"),
  totalSpent: document.getElementById("total-spent"),
  spendingCaption: document.getElementById("spending-caption"),
  budgetRemaining: document.getElementById("budget-remaining"),
  budgetCaption: document.getElementById("budget-caption"),
  expenseCount: document.getElementById("expense-count"),
  countCaption: document.getElementById("count-caption"),
  transactionList: document.getElementById("transaction-list"),
  categoryList: document.getElementById("category-list"),
  categoryTotal: document.getElementById("category-total"),
  categoryFilter: document.getElementById("category-filter"),
  searchInput: document.getElementById("search-input"),
  currencySelect: document.getElementById("currency-select"),
  budgetInput: document.getElementById("budget-input"),
  budgetStatus: document.getElementById("budget-status"),
  storageNotice: document.getElementById("storage-notice"),
  dialog: document.getElementById("expense-dialog"),
  expenseForm: document.getElementById("expense-form"),
  nameLabel: document.getElementById("display-name-label"),
  nameButton: document.getElementById("edit-name"),
  nameDialog: document.getElementById("name-dialog"),
  nameForm: document.getElementById("name-form"),
  nameInput: document.getElementById("display-name")
};

let state = loadState();
let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1);

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadState() {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return { expenses: [], budget: 0, currency: "INR", name: "Uma" };

    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Saved data has an unexpected format.");
    const allowedCategories = new Set(categories.map((category) => category.id));
    const expenses = Array.isArray(parsed.expenses)
      ? parsed.expenses.filter((expense) => expense && typeof expense.id === "string" && typeof expense.name === "string" && expense.name.trim() && Number.isFinite(expense.amount) && expense.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(expense.date) && allowedCategories.has(expense.category))
      : [];

    return {
      expenses,
      budget: Number.isFinite(parsed.budget) && parsed.budget >= 0 ? parsed.budget : 0,
      currency: Object.hasOwn(currencyLocales, parsed.currency) ? parsed.currency : "INR",
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim().slice(0, 32) : "Uma"
    };
  } catch (error) {
    showStorageNotice(`Saved expenses couldn't be loaded: ${error.message}`);
    return { expenses: [], budget: 0, currency: "INR", name: "Uma" };
  }
}

function saveState() {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    showStorageNotice("");
    return true;
  } catch (error) {
    showStorageNotice(`Your changes couldn't be saved on this device: ${error.message}`);
    return false;
  }
}

function showStorageNotice(message) {
  elements.storageNotice.textContent = message;
  elements.storageNotice.classList.toggle("is-visible", Boolean(message));
}

function formatMoney(amount, options = {}) {
  return new Intl.NumberFormat(currencyLocales[state.currency], {
    style: "currency",
    currency: state.currency,
    maximumFractionDigits: 2,
    ...options
  }).format(amount);
}

function getMonthExpenses() {
  return state.expenses.filter((expense) => {
    const date = new Date(`${expense.date}T00:00:00`);
    return date.getFullYear() === visibleMonth.getFullYear() && date.getMonth() === visibleMonth.getMonth();
  });
}

function renderSummary(monthExpenses, total) {
  const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(visibleMonth);
  elements.monthLabel.textContent = monthName;
  document.getElementById("summary-month").textContent = monthName.toLocaleUpperCase("en");
  elements.totalSpent.textContent = formatMoney(total);
  elements.spendingCaption.textContent = total > 0 ? `Across ${new Set(monthExpenses.map((expense) => expense.category)).size} categories` : "Across all categories";
  elements.expenseCount.textContent = String(monthExpenses.length);
  elements.countCaption.textContent = monthExpenses.length === 1 ? "One entry this month" : `${monthExpenses.length} entries this month`;

  const budgetCard = document.querySelector(".summary-budget");
  budgetCard.classList.toggle("is-over-budget", state.budget > 0 && total > state.budget);
  if (state.budget > 0) {
    const remaining = state.budget - total;
    elements.budgetRemaining.textContent = formatMoney(remaining);
    elements.budgetCaption.textContent = remaining < 0 ? `${formatMoney(Math.abs(remaining))} over your limit` : `${formatMoney(state.budget)} monthly budget`;
    elements.budgetStatus.textContent = remaining < 0
      ? `${formatMoney(Math.abs(remaining))} over your monthly limit`
      : `${formatMoney(total)} of ${formatMoney(state.budget)} used`;
  } else {
    elements.budgetRemaining.textContent = "Not set";
    elements.budgetCaption.textContent = "Choose a monthly budget below";
    elements.budgetStatus.textContent = "No budget set";
  }
}

function renderTransactions(monthExpenses) {
  const query = elements.searchInput.value.trim().toLocaleLowerCase();
  const selectedCategory = elements.categoryFilter.value;
  const filtered = monthExpenses
    .filter((expense) => selectedCategory === "all" || expense.category === selectedCategory)
    .filter((expense) => expense.name.toLocaleLowerCase().includes(query) || categoryLabel(expense.category).toLocaleLowerCase().includes(query))
    .sort((first, second) => second.date.localeCompare(first.date) || second.id.localeCompare(first.id));

  if (filtered.length === 0) {
    const hasMonthExpenses = monthExpenses.length > 0;
    const title = hasMonthExpenses ? "No matching expenses" : "Your ledger is clear";
    const message = hasMonthExpenses ? "Try a different search or category." : "Add your first expense to see it here.";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = '<span class="empty-mark" aria-hidden="true">＋</span>';
    const heading = document.createElement("h3");
    heading.textContent = title;
    const copy = document.createElement("p");
    copy.textContent = message;
    empty.append(heading, copy);
    elements.transactionList.replaceChildren(empty);
    return;
  }

  const rows = filtered.map((expense) => {
    const category = categories.find((item) => item.id === expense.category);
    const row = document.createElement("article");
    row.className = "transaction-row";

    const mark = document.createElement("span");
    mark.className = "category-mark";
    mark.dataset.category = expense.category;
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = category.mark;

    const copy = document.createElement("div");
    copy.className = "transaction-copy";
    const name = document.createElement("p");
    name.className = "transaction-name";
    name.textContent = expense.name;
    const meta = document.createElement("p");
    meta.className = "transaction-meta";
    const date = document.createElement("span");
    date.textContent = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(`${expense.date}T00:00:00`));
    const label = document.createElement("span");
    label.textContent = category.label;
    meta.append(date, label);
    copy.append(name, meta);

    const amount = document.createElement("span");
    amount.className = "transaction-amount";
    amount.textContent = formatMoney(expense.amount);

    const remove = document.createElement("button");
    remove.className = "delete-button";
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete ${expense.name}`);
    remove.title = "Delete expense";
    remove.textContent = "×";
    remove.addEventListener("click", () => deleteExpense(expense.id));

    row.append(mark, copy, amount, remove);
    return row;
  });
  elements.transactionList.replaceChildren(...rows);
}

function renderCategories(monthExpenses, total) {
  elements.categoryTotal.textContent = total > 0 ? formatMoney(total) : "";
  const totals = new Map(categories.map((category) => [category.id, 0]));
  for (const expense of monthExpenses) totals.set(expense.category, totals.get(expense.category) + expense.amount);

  const active = categories
    .map((category) => ({ ...category, total: totals.get(category.id) }))
    .filter((category) => category.total > 0)
    .sort((first, second) => second.total - first.total);

  if (active.length === 0) {
    const message = document.createElement("p");
    message.className = "category-empty";
    message.textContent = "Your spending breakdown will appear here once you add an expense.";
    elements.categoryList.replaceChildren(message);
    return;
  }

  const rows = active.map((category) => {
    const row = document.createElement("div");
    row.className = "category-row";
    row.dataset.category = category.id;
    const top = document.createElement("div");
    top.className = "category-row-top";
    const name = document.createElement("span");
    name.className = "category-name";
    const dot = document.createElement("span");
    dot.className = "category-dot";
    dot.dataset.category = category.id;
    dot.setAttribute("aria-hidden", "true");
    name.append(dot, document.createTextNode(category.label));
    const amount = document.createElement("span");
    amount.className = "category-amount";
    amount.textContent = formatMoney(category.total);
    top.append(name, amount);
    const bar = document.createElement("div");
    bar.className = "category-bar";
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", `${category.label}: ${Math.round((category.total / total) * 100)} percent of spending`);
    const fill = document.createElement("span");
    fill.style.width = `${(category.total / total) * 100}%`;
    bar.append(fill);
    row.append(top, bar);
    return row;
  });
  elements.categoryList.replaceChildren(...rows);
}

function render() {
  elements.nameLabel.textContent = state.name;
  const monthExpenses = getMonthExpenses();
  const total = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  renderSummary(monthExpenses, total);
  renderTransactions(monthExpenses);
  renderCategories(monthExpenses, total);
}

function categoryLabel(categoryId) {
  return categories.find((category) => category.id === categoryId)?.label ?? "Other";
}

function updateCurrencySymbols() {
  const symbol = currencySymbols[state.currency];
  document.getElementById("budget-currency-symbol").textContent = symbol;
  document.getElementById("form-currency-symbol").textContent = symbol;
}

function deleteExpense(expenseId) {
  const previous = state.expenses;
  state.expenses = previous.filter((expense) => expense.id !== expenseId);
  if (!saveState()) state.expenses = previous;
  render();
}

document.getElementById("previous-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  render();
});

document.getElementById("next-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  render();
});

document.getElementById("open-expense-dialog").addEventListener("click", () => {
  document.getElementById("expense-date").value = dateKey(today);
  elements.dialog.showModal();
  document.getElementById("expense-name").focus();
});

function closeDialog() {
  elements.dialog.close();
}

document.getElementById("close-expense-dialog").addEventListener("click", closeDialog);
document.getElementById("cancel-expense").addEventListener("click", closeDialog);
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) closeDialog();
});

elements.expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(elements.expenseForm);
  const expense = {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: String(formData.get("name")).trim(),
    amount: Number(formData.get("amount")),
    date: String(formData.get("date")),
    category: String(formData.get("category"))
  };
  if (!expense.name || !Number.isFinite(expense.amount) || expense.amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(expense.date)) return;

  state.expenses.push(expense);
  if (!saveState()) state.expenses.pop();
  visibleMonth = new Date(Number(expense.date.slice(0, 4)), Number(expense.date.slice(5, 7)) - 1, 1);
  elements.expenseForm.reset();
  closeDialog();
  render();
});

elements.searchInput.addEventListener("input", render);
elements.categoryFilter.addEventListener("change", render);
elements.currencySelect.value = state.currency;
elements.currencySelect.addEventListener("change", () => {
  const previous = state.currency;
  state.currency = elements.currencySelect.value;
  updateCurrencySymbols();
  if (!saveState()) {
    state.currency = previous;
    elements.currencySelect.value = previous;
    updateCurrencySymbols();
  }
  render();
});

elements.budgetInput.value = state.budget > 0 ? String(state.budget) : "";
elements.budgetInput.addEventListener("change", () => {
  const value = elements.budgetInput.value === "" ? 0 : Number(elements.budgetInput.value);
  if (!Number.isFinite(value) || value < 0) {
    elements.budgetInput.value = state.budget > 0 ? String(state.budget) : "";
    return;
  }
  const previous = state.budget;
  state.budget = value;
  if (!saveState()) {
    state.budget = previous;
    elements.budgetInput.value = previous > 0 ? String(previous) : "";
  }
  render();
});

elements.nameButton.addEventListener("click", () => {
  elements.nameInput.value = state.name;
  elements.nameDialog.showModal();
  elements.nameInput.focus();
});

function closeNameDialog() {
  elements.nameDialog.close();
}

document.getElementById("close-name-dialog").addEventListener("click", closeNameDialog);
document.getElementById("cancel-name").addEventListener("click", closeNameDialog);
elements.nameForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = elements.nameInput.value.trim();
  if (!name) return;

  const previous = state.name;
  state.name = name.slice(0, 32);
  if (!saveState()) state.name = previous;
  closeNameDialog();
  render();
});

updateCurrencySymbols();
render();