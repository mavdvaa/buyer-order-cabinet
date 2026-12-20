import * as repository from "../repositories/orderRepository.js";

export const statuses = [
  {
    id: "received",
    label: "Заявка получена",
    shortLabel: "Получена",
    description: "Мы получили вашу заявку. Скоро начнём подбирать товары у поставщиков.",
    next: "Как только появятся предложения, покажем подобранные товары, цены и сроки.",
    action: null,
  },
  {
    id: "processing",
    label: "Подбираем товары",
    shortLabel: "Подбор",
    description: "Сверяем характеристики и наличие: 9 позиций подобраны, одна ещё ожидает.",
    next: "Когда предложение будет готово, вы сможете проверить товары и решить, подходят ли замены.",
    action: null,
  },
  {
    id: "awaiting_buyer",
    label: "Нужно ваше решение",
    shortLabel: "Ваше решение",
    description: "Проверьте подобранные товары. Одна позиция пока без предложения и не включена в сумму.",
    next: "Одобрите 9 предложенных позиций, чтобы зафиксировать их стоимость и открыть учебный счёт.",
    action: "Отметьте товары, которые не подходят. После выбора появится кнопка подтверждения замены.",
  },
  {
    id: "invoice_ready",
    label: "Предложение одобрено",
    shortLabel: "Одобрено",
    description: "Вы одобрили 9 подобранных позиций. Их стоимость зафиксирована.",
    next: "Учебный PDF-счёт доступен для скачивания. Десятая позиция в него не входит.",
    action: "Счёт учебный, он не предназначен для оплаты.",
  },
];

export function getOrderView() {
  const order = repository.getOrder();
  const itemViews = order.items.map((item) => ({
    ...item,
    customerName: item.clientName,
    unitPrice: item.unitPriceKopecks === null ? null : item.unitPriceKopecks / 100,
    total: item.lineTotalKopecks === null ? null : item.lineTotalKopecks / 100,
    shipment: item.shippingEta,
    replacementRequested: order.replacementRequests.includes(item.id),
    replacementSelected: order.selectedReplacementIds.includes(item.id),
  }));
  const totalKopecks = order.items.reduce(
    (sum, item) => sum + (item.lineTotalKopecks || 0),
    0
  );
  if (totalKopecks !== order.totalKopecks) {
    throw new Error("Сумма позиций не совпадает с итогом учебной заявки.");
  }
  const quotedKopecks = itemViews.reduce(
    (sum, item) => sum + (item.replacementRequested ? 0 : (item.lineTotalKopecks || 0)),
    0
  );
  const currentStatus = { ...statuses.find((status) => status.id === order.status) };
  if (order.status === "processing" && order.replacementRequests.length) {
    currentStatus.description =
      `Подбираем замену для ${order.replacementRequests.length} позиции. ` +
      "Её прежняя цена временно исключена из итога.";
  }
  if (order.status === "awaiting_buyer" && order.replacementRequests.length) {
    currentStatus.action =
      "По отмеченным позициям ещё подбирается замена. Можно оставить текущий вариант или дождаться нового предложения.";
  }
  if (order.status === "awaiting_buyer" && order.selectedReplacementIds.length) {
    currentStatus.action =
      `Выбрано ${order.selectedReplacementIds.length} позиций для замены. ` +
      "Подтвердите замену или снимите выбор.";
  }

  return {
    ...order,
    items: itemViews,
    selectedReplacementIds: [...order.selectedReplacementIds],
    total: quotedKopecks / 100,
    estimatedItemCount: itemViews.filter(
      (item) => item.status === "matched" && !item.replacementRequested
    ).length,
    pendingItemCount: itemViews.filter(
      (item) => item.status === "pending" || item.replacementRequested
    ).length,
    statuses,
    currentStatus,
  };
}

export function setStatus(statusId) {
  if (!statuses.some((status) => status.id === statusId) || statusId === "invoice_ready") {
    const error = new Error("Выберите один из доступных демонстрационных статусов.");
    error.status = 400;
    throw error;
  }
  const order = repository.getOrder();
  if (order.approved) {
    repository.resetOrder(statusId);
  } else {
    repository.clearReplacementSelection();
    repository.updateStatus(statusId);
  }
  return getOrderView();
}

export function selectReplacementItems(itemIds) {
  const order = repository.getOrder();
  if (order.status !== "awaiting_buyer") {
    const error = new Error("Выбирать товары для замены можно на этапе проверки предложения.");
    error.status = 409;
    throw error;
  }
  if (!Array.isArray(itemIds)) {
    const error = new Error("Передайте список выбранных позиций.");
    error.status = 400;
    throw error;
  }

  const selectedIds = [...new Set(itemIds.map(Number))];
  const validItems = selectedIds.every((itemId) => {
    const item = order.items.find((candidate) => candidate.id === itemId);
    return item?.status === "matched" && !order.replacementRequests.includes(itemId);
  });
  if (!validItems) {
    const error = new Error("Выберите подобранные товары, по которым ещё не запрошена замена.");
    error.status = 400;
    throw error;
  }

  repository.setReplacementSelection(selectedIds);
  return getOrderView();
}

export function confirmReplacementRequests() {
  const order = repository.getOrder();
  if (order.status !== "awaiting_buyer") {
    const error = new Error("Подтвердить замену можно только после проверки предложения.");
    error.status = 409;
    throw error;
  }
  if (!order.selectedReplacementIds.length) {
    const error = new Error("Сначала выберите товары, которые нужно заменить.");
    error.status = 400;
    throw error;
  }

  repository.confirmReplacementSelection();
  return getOrderView();
}

export function keepCurrentOffer(itemId) {
  const order = repository.getOrder();
  const id = Number(itemId);
  if (
    !["processing", "awaiting_buyer"].includes(order.status) ||
    !order.replacementRequests.includes(id)
  ) {
    const error = new Error("Для этой позиции нет активного запроса на замену.");
    error.status = 409;
    throw error;
  }

  repository.removeReplacementRequest(id);
  repository.updateStatus("awaiting_buyer");
  return getOrderView();
}

export function approveOffer() {
  const order = repository.getOrder();
  if (order.status !== "awaiting_buyer") {
    const error = new Error("Одобрить предложение можно только после его проверки.");
    error.status = 409;
    throw error;
  }
  if (order.replacementRequests.length || order.selectedReplacementIds.length) {
    const error = new Error("Сначала завершите или отмените запросы на замену.");
    error.status = 409;
    throw error;
  }

  repository.approveOrder();
  return getOrderView();
}
