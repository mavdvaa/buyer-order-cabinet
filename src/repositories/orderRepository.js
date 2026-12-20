import { order } from "../data/order.js";

export function getOrder() {
  return order;
}

export function updateStatus(status) {
  order.status = status;
  return order;
}

export function setReplacementSelection(itemIds) {
  order.selectedReplacementIds = [...itemIds];
}

export function clearReplacementSelection() {
  order.selectedReplacementIds = [];
}

export function confirmReplacementSelection() {
  for (const itemId of order.selectedReplacementIds) {
    if (!order.replacementRequests.includes(itemId)) {
      order.replacementRequests.push(itemId);
    }
  }
  order.selectedReplacementIds = [];
  order.status = "processing";
}

export function removeReplacementRequest(itemId) {
  order.replacementRequests = order.replacementRequests.filter((id) => id !== itemId);
}

export function approveOrder() {
  order.approved = true;
  order.status = "invoice_ready";
}

export function resetOrder(status = "awaiting_buyer") {
  order.status = status;
  order.approved = false;
  order.selectedReplacementIds = [];
  order.replacementRequests = [];
  return order;
}
