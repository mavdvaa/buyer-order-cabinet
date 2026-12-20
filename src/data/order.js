import { readFileSync } from "node:fs";

const sourceOrder = JSON.parse(
  readFileSync(new URL("./order.json", import.meta.url), "utf8")
);

export const order = {
  ...sourceOrder,
  invoice: {
    ...sourceOrder.invoice,
    url: "/api/invoice.pdf",
  },
  status: "awaiting_buyer",
  approved: false,
  selectedReplacementIds: [],
  replacementRequests: [],
  buyer: {
    company: sourceOrder.payer.name,
    inn: sourceOrder.payer.inn,
    kpp: sourceOrder.payer.kpp,
    address: sourceOrder.payer.address,
    email: sourceOrder.payer.email,
  },
  supplier: {
    company: "ООО Учебный поставщик (вымышленная организация)",
    taxNote: "Учебные реквизиты поставщика не указаны.",
    bank: "Банковские реквизиты не указаны.",
    account: "Учебный документ не предназначен для оплаты.",
  },
  payment: {
    status: sourceOrder.paymentStatus === "unpaid" ? "Не оплачено" : "Статус не указан",
    note: "Это учебный счёт, он не предназначен для реальной оплаты.",
  },
};
