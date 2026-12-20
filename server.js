import { createApp } from "./src/server.js";

const port = Number(process.env.PORT || 3000);
const app = createApp();

app.listen(port, "0.0.0.0", () => {
  console.log(`Кабинет покупателя запущен: http://localhost:${port}`);
});
