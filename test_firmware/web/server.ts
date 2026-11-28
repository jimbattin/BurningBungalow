import app from "./src/index.html";

const port = Number(process.env.PORT ?? 3000);
Bun.serve({ port, routes: { "/": app }, development: { hmr: true } });
console.log(`bbtest: http://localhost:${port}/`);
