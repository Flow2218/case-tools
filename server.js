import http from "node:http";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");
const refreshScript = join(__dirname, "scripts", "export_agent_xlsx.py");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 5179);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    if (req.method === "POST" && url.pathname === "/api/refresh") {
      const result = await refreshWorkbookData();
      return sendJson(res, result);
    }

    if (req.method !== "GET") {
      return sendJson(res, { error: "Method not allowed" }, 405);
    }

    const filePath = resolvePublicFile(url.pathname);
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(body);
  } catch (error) {
    if (error.code === "ENOENT") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    sendJson(res, { error: error.message || "Internal server error" }, 500);
  }
});

server.listen(port, host, () => {
  console.log(`case-tools running at http://${host}:${port}`);
});

function resolvePublicFile(pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const normalized = normalize(safePath).replace(/^(\.\.[/\\])+/, "");
  return join(publicDir, normalized);
}

function sendJson(res, payload, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function refreshWorkbookData() {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", [refreshScript], {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr || stdout || `refresh failed with code ${code}`));
        return;
      }
      resolve({
        ok: true,
        message: stdout.trim() || "表格已刷新",
        refreshedAt: new Date().toISOString()
      });
    });
  });
}
