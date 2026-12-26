#!/usr/bin/env node
/**
 * VPS asset engine.
 * POST /asset-engine/from-png with a PNG body and receive a GLB.
 * GET /asset-engine/health reports that the engine is up.
 */
import http from "node:http";
import { buildAsset } from "../tools/png_to_glb.mjs";

const port = Number(process.env.ASSET_ENGINE_PORT || 8787);
const host = process.env.ASSET_ENGINE_HOST || "127.0.0.1";
const maxBytes = 8 * 1024 * 1024;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && (url.pathname === "/asset-engine/health" || url.pathname === "/health")) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, engine: "png-asset" }));
    return;
  }
  if (req.method === "POST" && (url.pathname === "/asset-engine/from-png" || url.pathname === "/from-png")) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) {
        res.writeHead(413, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "PNG is larger than 8 MB" }));
        return;
      }
      chunks.push(chunk);
    }
    try {
      const built = buildAsset(Buffer.concat(chunks), {
        step: Number(url.searchParams.get("step") || 5),
        height: Number(url.searchParams.get("height") || 1.78),
      });
      res.writeHead(200, {
        "content-type": "model/gltf-binary",
        "x-asset-triangles": String(built.triangles),
      });
      res.end(built.glb);
    } catch (err) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(err.message || err) }));
    }
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "Use POST /asset-engine/from-png" }));
});

server.listen(port, host, () => {
  console.log(`PNG asset engine listening on http://${host}:${port}`);
});
