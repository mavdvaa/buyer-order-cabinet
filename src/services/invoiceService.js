import { readFile } from "node:fs/promises";
import { getOrder } from "../repositories/orderRepository.js";

const invoiceFile = new URL("../data/invoice-demo.pdf", import.meta.url);

export function getInvoicePdf() {
  if (!getOrder().approved) {
    const error = new Error("Сначала одобрите предложение, чтобы открыть учебный счёт.");
    error.status = 409;
    throw error;
  }
  return readFile(invoiceFile);
}
