const http = require("http");

const server = http.createServer((req, res) => {
  res.setHeader("Content-Type", "text/plain");

  if (req.url === "/health") {
    res.statusCode = 200;
    return res.end("OK");
  }

  res.statusCode = 200;
  res.end("Laboratorio Docker UniSENAI");
});

server.listen(3000, "0.0.0.0", () => {
  console.log("Servidor iniciado na porta 3000");
});
