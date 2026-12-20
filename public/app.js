const moneyFormat = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});
const statusSelect = document.querySelector("#demo-status");
const toast = document.querySelector("#toast");
let toastTimer;
let currentOrder = null;
let demoActionInProgress = false;

function appendText(parent, tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value;
  parent.append(node);
  return node;
}

function renderTimeline(order) {
  const root = document.querySelector("#timeline");
  root.replaceChildren();
  const activeIndex = order.statuses.findIndex((status) => status.id === order.status);
  const progress = document.createElement("span");
  progress.className = "timeline-progress";
  progress.style.width = `${activeIndex / (order.statuses.length - 1) * 100}%`;
  root.append(progress);

  order.statuses.forEach((status, index) => {
    const step = document.createElement("div");
    step.className = "timeline-step";
    if (index < activeIndex) step.classList.add("done");
    if (index === activeIndex) step.classList.add("current");
    step.setAttribute("aria-current", index === activeIndex ? "step" : "false");
    appendText(step, "span", "step-dot", index < activeIndex ? "✓" : "");
    appendText(step, "span", "", status.shortLabel);
    root.append(step);
  });
}

function addItemAction(parent, itemId, label, action, selected = false) {
  const actions = document.createElement("div");
  actions.className = "item-actions";
  const button = document.createElement("button");
  button.className = action === "replace" ? "replace-button" : "keep-button";
  if (selected) button.classList.add("selected");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => {
    if (action === "replace") {
      toggleReplacementSelection(itemId);
      return;
    }
    submitDemoAction(`/api/demo/items/${itemId}/${action}`);
  });
  actions.append(button);
  parent.append(actions);
}

function toggleReplacementSelection(itemId) {
  const selectedIds = new Set(currentOrder.selectedReplacementIds);
  if (selectedIds.has(itemId)) selectedIds.delete(itemId);
  else selectedIds.add(itemId);
  submitDemoAction("/api/demo/replacements/select", { itemIds: [...selectedIds] });
}

function renderItems(items, order) {
  const root = document.querySelector("#items-list");
  root.replaceChildren();

  items.forEach((item) => {
    const row = document.createElement("article");
    row.className = `item-row${item.total === null || item.replacementRequested ? " pending" : ""}`;
    if (item.replacementSelected) row.classList.add("replacement-selected");
    const name = document.createElement("div");
    name.className = "item-name";
    appendText(name, "div", "customer-product", item.customerName);

    if (order.status === "received") {
      appendText(name, "span", "pending-label", "Подбор начнётся после регистрации заявки");
      row.append(name);
      appendText(row, "div", "item-quantity", `${item.quantity} ${item.unit}`);
      appendText(row, "div", "pending-amount", "После подбора");
      appendText(row, "div", "shipment", "Срок уточняется");
      root.append(row);
      return;
    }

    if (item.supplierName) {
      appendText(name, "div", "supplier-product", item.supplierName);
      if (item.supplierSku) {
        appendText(name.lastElementChild, "span", "supplier-sku", `· арт. ${item.supplierSku}`);
      }
    } else {
      appendText(name, "span", "pending-label", "Поставщик подбирается");
    }
    if (item.replacementRequested) {
      appendText(name, "span", "replacement-note", "Запрошена замена — подбираем новый вариант");
      addItemAction(name, item.id, "Оставить текущий вариант", "keep");
    } else if (order.status === "awaiting_buyer" && item.total !== null) {
      if (item.replacementSelected) {
        appendText(name, "span", "replacement-note", "Выбрано для замены");
      }
      addItemAction(
        name,
        item.id,
        item.replacementSelected ? "Отменить выбор" : "Заменить",
        "replace",
        item.replacementSelected
      );
    }
    row.append(name);

    appendText(row, "div", "item-quantity", `${item.quantity} ${item.unit}`);
    if (item.total === null || item.replacementRequested) {
      const pendingText = item.replacementRequested ? "Пересчитаем после подбора" : "Цена уточняется";
      appendText(row, "div", "pending-amount", pendingText);
    } else {
      const price = document.createElement("div");
      price.className = "item-price";
      appendText(price, "strong", "", moneyFormat.format(item.total));
      appendText(price, "small", "", `${moneyFormat.format(item.unitPrice)} / ${item.unit}`);
      row.append(price);
    }
    appendText(
      row,
      "div",
      "shipment",
      item.replacementRequested ? "После подбора" : item.shipment || "После подбора"
    );
    root.append(row);
  });
}

function renderOrder(order) {
  currentOrder = order;
  const status = order.currentStatus;
  document.title = `Заявка №${order.number} — кабинет покупателя`;
  document.querySelector("#breadcrumb-number").textContent = order.number;
  document.querySelector("#order-number").textContent = order.number;
  document.querySelector("#footer-order-number").textContent = order.number;
  document.querySelector("#order-caption").textContent = `Учебные данные · счёт ${order.invoice.number}`;
  document.querySelector("#status-chip-text").textContent = status.label;
  document.querySelector("#current-title").textContent = status.label;
  document.querySelector("#current-description").textContent = status.description;
  document.querySelector("#next-description").textContent = status.next;
  statusSelect.value = order.status;
  renderTimeline(order);

  const action = document.querySelector("#buyer-action");
  action.hidden = !status.action;
  if (status.action) document.querySelector("#buyer-action-text").textContent = status.action;

  const totalIsVisible = order.status !== "received";
  document.querySelector("#order-total").textContent =
    totalIsVisible ? moneyFormat.format(order.total) : "—";
  document.querySelector("#table-total").textContent =
    totalIsVisible ? moneyFormat.format(order.total) : "—";
  document.querySelector("#total-tag").textContent = order.approved
    ? "Окончательно"
    : totalIsVisible ? "Предварительно" : "Подбор не начат";
  document.querySelector("#total-label").textContent = order.approved
    ? "Окончательная стоимость одобренных позиций"
    : totalIsVisible ? "Итого по оценённым позициям" : "Стоимость появится после подбора";
  document.querySelector("#table-total-label").textContent = order.approved
    ? "Окончательная стоимость одобренных позиций"
    : "Итог по оценённым позициям";
  document.querySelector("#total-note").textContent = order.approved
    ? `Одобрено ${order.estimatedItemCount} позиций. ${order.pendingItemCount} позиция не включена в счёт.`
    : order.status === "received"
      ? "Заявка получена. Скоро начнём подбирать товары."
      : `Оценены ${order.estimatedItemCount} из ${order.items.length} позиций. ${order.pendingItemCount} позиция ещё в подборе.`;
  document.querySelector("#items-counter").textContent = order.status === "received"
    ? "Подбор скоро начнётся"
    : `${order.estimatedItemCount} подобрано · ${order.pendingItemCount} ожидает`;
  document.querySelector("#invoice-caption").textContent = order.invoice.number;
  const invoiceButton = document.querySelector("#invoice-button");
  invoiceButton.href = order.invoice.url;
  invoiceButton.hidden = !order.approved;
  document.querySelector("#invoice-locked").hidden = order.approved;
  document.querySelector("#invoice-locked").textContent = order.status === "received"
    ? "Счёт появится после подбора и одобрения предложения."
    : "Одобрите предложение, чтобы открыть учебный счёт.";
  document.querySelector("#invoice-note").textContent =
    order.approved
      ? "Окончательная сумма за одобренные позиции. Учебный документ не предназначен для оплаты."
      : "Вымышленные реквизиты. Учебный документ не предназначен для оплаты.";

  document.querySelector("#buyer-company").textContent = order.buyer.company;
  document.querySelector("#buyer-tax").textContent = `${order.buyer.inn} / ${order.buyer.kpp}`;
  document.querySelector("#buyer-address").textContent = order.buyer.address;
  const email = document.querySelector("#buyer-email");
  email.href = `mailto:${order.buyer.email}`;
  email.querySelector("span:last-child").textContent = order.buyer.email;

  document.querySelector("#payment-status").textContent = order.payment.status;
  document.querySelector("#payment-note").textContent = order.payment.note;
  document.querySelector("#supplier-company").textContent = order.supplier.company;
  document.querySelector("#supplier-tax").textContent = order.supplier.taxNote;
  document.querySelector("#supplier-bank").textContent = order.supplier.bank;
  document.querySelector("#supplier-account").textContent = order.supplier.account;
  renderItems(order.items, order);

  const selectedCount = order.selectedReplacementIds.length;
  const replacementPanel = document.querySelector("#replacement-confirm-panel");
  replacementPanel.hidden = order.status !== "awaiting_buyer" || order.approved || selectedCount === 0;
  document.querySelector("#replacement-confirm-note").textContent =
    `Выбрано ${selectedCount} позиций. После подтверждения заявка вернётся в подбор, а их цены временно исключатся из итога.`;
  document.querySelector("#confirm-replacements").textContent =
    `Подтвердить замену (${selectedCount})`;

  const approvalPanel = document.querySelector("#approval-panel");
  approvalPanel.hidden =
    order.status !== "awaiting_buyer" || order.approved || selectedCount > 0;
  const approveButton = document.querySelector("#approve-offer");
  approveButton.disabled = order.replacementRequests.length > 0 || selectedCount > 0;
  approveButton.textContent = `Одобрить ${order.estimatedItemCount} позиций`;
  document.querySelector("#approval-note").textContent = order.replacementRequests.length
    ? "Сначала дождитесь подбора замены или оставьте текущий вариант."
    : `После одобрения сумма ${moneyFormat.format(order.total)} станет окончательной для этих позиций. Десятая позиция в сумму не входит.`;
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

async function loadOrder() {
  const response = await fetch("/api/order");
  if (!response.ok) throw new Error("Не удалось загрузить заявку.");
  renderOrder(await response.json());
}

async function submitDemoAction(url, payload) {
  if (demoActionInProgress) return;
  demoActionInProgress = true;
  try {
    const options = { method: "POST" };
    if (payload) {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(url, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Не удалось обновить заявку.");
    renderOrder(result);
    showToast(`Статус заявки: ${result.currentStatus.label}`);
  } catch (error) {
    showToast(error.message);
    await loadOrder();
  } finally {
    demoActionInProgress = false;
  }
}

statusSelect.addEventListener("change", async () => {
  statusSelect.disabled = true;
  await submitDemoAction("/api/demo/status", { status: statusSelect.value });
  statusSelect.disabled = false;
});

document.querySelector("#approve-offer").addEventListener("click", () => {
  submitDemoAction("/api/demo/approve");
});

document.querySelector("#confirm-replacements").addEventListener("click", () => {
  submitDemoAction("/api/demo/replacements/confirm");
});

loadOrder().catch((error) => {
  document.querySelector("#current-title").textContent = "Не удалось загрузить заявку";
  document.querySelector("#current-description").textContent = error.message;
  showToast(error.message);
});
