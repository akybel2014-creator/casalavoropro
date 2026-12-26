import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cookieParser from "cookie-parser";
import { createServer as createViteServer } from "vite";
import { apiRouter } from "./server/routes.ts";
import { serverEnv } from "./server/env.ts";
import { matchIndexNowKeyFile } from "./server/indexnow.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STATIC_MANIFEST_FALLBACK = {
  id: "/",
  name: "CasaLavoroPRO",
  short_name: "CasaLavoro",
  description:
    "App Gestionale Mobile e marketplace italiano per lavori in casa, preventivi gratuiti e professionisti verificati.",
  theme_color: "#0B132B",
  background_color: "#0B132B",
  display: "standalone",
  start_url: "/",
  scope: "/",
  icons: [
    { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(cookieParser());
  app.use(express.json({ limit: "15mb" }));

  // Static /manifest.webmanifest served directly without SSR/Vite latency
  const distPath = path.join(__dirname, "dist");
  const publicPath = path.join(__dirname, "public");
  app.get("/manifest.webmanifest", (_req, res) => {
    const distManifest = path.join(distPath, "manifest.webmanifest");
    const publicManifest = path.join(publicPath, "manifest.webmanifest");
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(distManifest)) {
      return res.sendFile(distManifest);
    }
    if (fs.existsSync(publicManifest)) {
      return res.sendFile(publicManifest);
    }
    return res.json(STATIC_MANIFEST_FALLBACK);
  });

  // Serve /.well-known/*.json directly as application/json (never intercepted by SPA fallback)
  app.get(["/.well-known/ard.json", "/.well-known/ai-catalog.json"], (req, res, next) => {
    const rel = req.path.replace(/^\/+/, "");
    const distFile = path.join(distPath, rel);
    const publicFile = path.join(publicPath, rel);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(distFile)) {
      return res.sendFile(distFile);
    }
    if (fs.existsSync(publicFile)) {
      return res.sendFile(publicFile);
    }
    return next();
  });

  // Serve IndexNow verification file dynamically from env (no hardcoded key in public/)
  app.get(/^\/[A-Za-z0-9-]{8,128}\.txt$/, (req, res, next) => {
    const matchedKey = matchIndexNowKeyFile(req.path, serverEnv.indexNowKey);
    if (!matchedKey) {
      return next();
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(200).send(matchedKey);
  });

  // Mount API routes before SPA/SSR catch-all
  app.use("/api", apiRouter);

  const isProd = serverEnv.isProd;

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result?.code) return next();
        const patched = result.code
          .replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR disabled: WebSocket connection skipped */"
          )
          .replace(
            'throw new Error("send was called before connect");',
            "return;"
          )
          .replace(
            'throw new Error("invoke was called before connect");',
            "return;"
          );
        res.setHeader("Cache-Control", "no-store");
        res.type("application/javascript").send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          const ext = path.extname(filePath).toLowerCase();
          if (base === "sw.js") {
            res.setHeader("Cache-Control", "max-age=0, must-revalidate");
            res.setHeader("Service-Worker-Allowed", "/");
          } else if (base === "manifest.webmanifest") {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
            res.setHeader("Cache-Control", "public, max-age=3600");
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) ||
            [".webp", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".woff2", ".woff"].includes(ext)
          ) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      if (req.path === "/api" || req.path.startsWith("/api/")) {
        return res.status(404).json({ detail: "Endpoint API non trovato" });
      }
      if (req.path.startsWith("/.well-known/")) {
        return res.status(404).json({ detail: "Manifest non trovato" });
      }
      return res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const portFlagIdx = process.argv.indexOf("--port");
  const cliPort =
    portFlagIdx !== -1 && process.argv[portFlagIdx + 1]
      ? parseInt(process.argv[portFlagIdx + 1], 10)
      : NaN;
  const PORT =
    Number.isFinite(cliPort) && cliPort > 0
      ? cliPort
      : !isProd
        ? 3000
        : serverEnv.port;

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CasaLavoroPRO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
