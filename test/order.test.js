import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createApp } from "../src/server.js";
import {
  approveOffer,
  confirmReplacementRequests,
  getOrderView,
  keepCurrentOffer,
  selectReplacementItems,
  setStatus,
} from "../src/services/orderService.js";
import { resetOrder } from "../src/repositories/orderRepository.js";

test("the provided training order has the supplied number, ten lines, and 131,786 RUB total", () => {
  resetOrder();
  const order = getOrderView();
  assert.equal(order.number, "853933");
  assert.equal(order.status, "awaiting_buyer");
  assert.equal(order.items.length, 10);
  assert.equal(order.estimatedItemCount, 9);
  assert.equal(order.pendingItemCount, 1);
  assert.equal(order.total, 131786);
  assert.equal(order.buyer.company, "ООО Учебный покупатель");
  assert.equal(order.items[0].customerName, "Труба НПВХ для наружной канализации SN4 Ду110, 3 м");
  assert.equal(order.items[0].supplierName, "Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм");
  assert.equal(order.items[0].unitPrice, 2038);
  assert.equal(order.items[0].total, 16304);
  assert.equal(order.items[9].total, null);
});

test("status transitions are reflected in buyer action and payment remains separate", () => {
  resetOrder();
  const received = setStatus("received");
  assert.match(received.currentStatus.description, /получили вашу заявку/);
  const processing = setStatus("processing");
  assert.match(processing.currentStatus.description, /9 позиций подобраны/);
  const review = setStatus("awaiting_buyer");
  assert.match(review.currentStatus.action, /Отметьте товары/);
  assert.equal(review.payment.status, "Не оплачено");
});

test("selected items stay in review until replacement is confirmed", () => {
  resetOrder();
  const selected = selectReplacementItems([1, 2]);
  assert.equal(selected.status, "awaiting_buyer");
  assert.deepEqual(selected.selectedReplacementIds, [1, 2]);
  assert.equal(selected.items[0].replacementSelected, true);
  assert.equal(selected.total, 131786);

  const picking = confirmReplacementRequests();
  assert.equal(picking.status, "processing");
  assert.deepEqual(picking.replacementRequests, [1, 2]);
  assert.equal(picking.selectedReplacementIds.length, 0);
  assert.equal(picking.total, 86522);
  assert.equal(picking.estimatedItemCount, 7);
  assert.equal(picking.pendingItemCount, 3);

  keepCurrentOffer(1);
  const review = keepCurrentOffer(2);
  assert.equal(review.status, "awaiting_buyer");
  assert.equal(review.items[0].replacementRequested, false);
  assert.equal(review.items[1].replacementRequested, false);
  assert.equal(review.total, 131786);
});

test("approval finalizes the available quote; invoice status cannot be selected directly", () => {
  resetOrder();
  assert.throws(() => setStatus("invoice_ready"), /доступных демонстрационных статусов/);
  const approved = approveOffer();
  assert.equal(approved.status, "invoice_ready");
  assert.equal(approved.approved, true);
  assert.equal(approved.total, 131786);
  assert.equal(approved.currentStatus.label, "Предложение одобрено");
});

test("empty confirmations, invalid statuses, and approval with unresolved changes are rejected", () => {
  resetOrder();
  assert.throws(() => setStatus("paid"), /доступных демонстрационных статусов/);
  assert.throws(() => confirmReplacementRequests(), /Сначала выберите товары/);
  assert.throws(() => selectReplacementItems([10]), /Выберите подобранные товары/);
  selectReplacementItems([1]);
  assert.throws(() => approveOffer(), /запросы на замену/);
  confirmReplacementRequests();
  setStatus("awaiting_buyer");
  assert.throws(() => approveOffer(), /запросы на замену/);
  resetOrder();
});

test("HTTP API serves the order and downloadable PDF invoice", async () => {
  resetOrder();
  const app = createApp();
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const pageResponse = await fetch(`${baseUrl}/`);
    assert.equal(pageResponse.status, 200);
    assert.match(await pageResponse.text(), /Кабинет покупателя/);

    const orderResponse = await fetch(`${baseUrl}/api/order`);
    const order = await orderResponse.json();
    assert.equal(orderResponse.status, 200);
    assert.equal(order.number, "853933");
    assert.equal(order.total, 131786);

    const lockedInvoice = await fetch(`${baseUrl}/api/invoice.pdf`);
    assert.equal(lockedInvoice.status, 409);
    const publicInvoice = await fetch(`${baseUrl}/materials/invoice-demo.pdf`);
    assert.equal(publicInvoice.status, 404);

    const emptyConfirmation = await fetch(`${baseUrl}/api/demo/replacements/confirm`, {
      method: "POST",
    });
    assert.equal(emptyConfirmation.status, 400);

    const missingStatusBody = await fetch(`${baseUrl}/api/demo/status`, {
      method: "POST",
    });
    assert.equal(missingStatusBody.status, 400);

    const missingSelectionBody = await fetch(`${baseUrl}/api/demo/replacements/select`, {
      method: "POST",
    });
    assert.equal(missingSelectionBody.status, 400);

    const selectionResponse = await fetch(`${baseUrl}/api/demo/replacements/select`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemIds: [1] }),
    });
    const selection = await selectionResponse.json();
    assert.equal(selection.status, "awaiting_buyer");
    assert.deepEqual(selection.selectedReplacementIds, [1]);
    assert.equal(selection.total, 131786);

    const replacementResponse = await fetch(`${baseUrl}/api/demo/replacements/confirm`, {
      method: "POST",
    });
    const replacement = await replacementResponse.json();
    assert.equal(replacement.status, "processing");
    assert.equal(replacement.total, 115482);

    const keepResponse = await fetch(`${baseUrl}/api/demo/items/1/keep`, { method: "POST" });
    assert.equal((await keepResponse.json()).status, "awaiting_buyer");

    const approveResponse = await fetch(`${baseUrl}/api/demo/approve`, { method: "POST" });
    const approved = await approveResponse.json();
    assert.equal(approved.approved, true);
    assert.equal(approved.total, 131786);

    const invoiceResponse = await fetch(`${baseUrl}/api/invoice.pdf`);
    const invoice = Buffer.from(await invoiceResponse.arrayBuffer());
    assert.equal(invoiceResponse.status, 200);
    assert.equal(invoiceResponse.headers.get("content-type"), "application/pdf");
    assert.match(invoiceResponse.headers.get("content-disposition"), /invoice-demo\.pdf/);
    assert.equal(invoice.subarray(0, 8).toString("ascii"), "%PDF-1.4");
    const suppliedInvoice = await readFile(
      new URL("../src/data/invoice-demo.pdf", import.meta.url)
    );
    assert.deepEqual(invoice, suppliedInvoice);

    const invalidStatusResponse = await fetch(`${baseUrl}/api/demo/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "paid" }),
    });
    assert.equal(invalidStatusResponse.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
