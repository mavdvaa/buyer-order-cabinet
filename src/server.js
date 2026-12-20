import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import orderRoutes from "./routes/router.js";

const publicDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");

export function createApp() {
  const app = express();

  app.use(express.json({ limit: "100kb" }));
  app.use("/api", orderRoutes);
  app.use(express.static(publicDirectory, { index: "index.html" }));

  app.use((request, response) => {
    response.status(404).json({ error: "Страница не найдена." });
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
    const message = status === 400
      ? "Передайте корректный JSON со статусом."
      : status === 413
        ? "Размер запроса превышает допустимый лимит."
        : status === 409
          ? error.message
          : "Не удалось выполнить запрос.";
    if (status >= 500) console.error("Ошибка обработки запроса:", error);
    response.status(status).json({ error: message });
  });

  return app;
}

const app = createApp();

export default app;
