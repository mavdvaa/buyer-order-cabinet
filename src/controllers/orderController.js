import {
  approveOffer as approveOfferService,
  confirmReplacementRequests as confirmReplacementRequestsService,
  getOrderView,
  keepCurrentOffer as keepCurrentOfferService,
  selectReplacementItems as selectReplacementItemsService,
  setStatus,
} from "../services/orderService.js";
import { getInvoicePdf } from "../services/invoiceService.js";

function sendAction(response, next, action) {
  try {
    response.set("Cache-Control", "no-store").json(action());
  } catch (error) {
    if (error.status) {
      response.status(error.status).json({ error: error.message });
      return;
    }
    next(error);
  }
}

export function updateStatus(request, response, next) {
  sendAction(response, next, () => setStatus(request.body?.status));
}

export function approveOffer(request, response, next) {
  sendAction(response, next, approveOfferService);
}

export function updateReplacementSelection(request, response, next) {
  sendAction(response, next, () => selectReplacementItemsService(request.body?.itemIds));
}

export function confirmReplacementRequests(request, response, next) {
  sendAction(response, next, confirmReplacementRequestsService);
}

export function keepCurrentOffer(request, response, next) {
  sendAction(response, next, () => keepCurrentOfferService(request.params.itemId));
}

export function getOrder(request, response) {
  response.set("Cache-Control", "no-store").json(getOrderView());
}

export async function downloadInvoice(request, response, next) {
  try {
    const [order, pdf] = await Promise.all([getOrderView(), getInvoicePdf()]);
    response
      .type("application/pdf")
      .attachment(order.invoice.filename)
      .set("Cache-Control", "no-store")
      .send(pdf);
  } catch (error) {
    next(error);
  }
}
