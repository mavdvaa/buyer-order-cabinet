import app from "./src/server.js";

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 3000);

  app.listen(port, "0.0.0.0", () => {
    console.log(`Кабинет покупателя запущен: http://localhost:${port}`);
  });
}

export default app;
