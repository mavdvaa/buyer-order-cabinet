import express from "express";
import {
  approveOffer,
  confirmReplacementRequests,
  downloadInvoice,
  getOrder,
  keepCurrentOffer,
  updateReplacementSelection,
  updateStatus,
} from "../controllers/orderController.js";

const router = express.Router();

router.get("/order", getOrder);
router.post("/demo/status", updateStatus);
router.post("/demo/approve", approveOffer);
router.post("/demo/replacements/select", updateReplacementSelection);
router.post("/demo/replacements/confirm", confirmReplacementRequests);
router.post("/demo/items/:itemId/keep", keepCurrentOffer);
router.get("/invoice.pdf", downloadInvoice);

export default router;
