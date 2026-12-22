// Stands in for Supabase Storage in E2E runs: same addresses, files kept in memory.
import http from "node:http";
import { E2E_STORAGE_KEY, E2E_STORAGE_PORT } from "./fixtures.mjs";

const ROOT = "/storage/v1/object/";
export function startFakeStorage() {
  const files = new Map();
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const path = req.url.startsWith(ROOT) ? req.url.slice(ROOT.length) : "";
    const send = (code, data = "{}", type = "application/json") => { res.writeHead(code, { "content-type": type }); res.end(data); };
    if (req.method === "GET" && path.startsWith("public/")) {
      const file = files.get(path.slice("public/".length));
      return file ? send(200, file, "image/webp") : send(404);
    }
    if (req.headers.apikey !== E2E_STORAGE_KEY) return send(403);
    if (req.method === "POST") { files.set(path, body); return send(200); }
    if (req.method === "DELETE") { for (const p of JSON.parse(body.toString()).prefixes) files.delete(`${path}/${p}`); return send(200); }
    return send(404);
  });
  return new Promise((resolve, reject) => { server.once("error", reject); server.listen(E2E_STORAGE_PORT, "127.0.0.1", () => resolve(server)); });
}
