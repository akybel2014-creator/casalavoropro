import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cookieParser from "cookie-parser";
import { createServer as createViteServer } from "vite";
import { seedDemoData } from "./server/store.ts";
import { apiRouter } from "./server/routes.ts";
import { serverEnv } from "./server/env.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  seedDemoData();

  const app = express();
  app.set("trust proxy", 1);

  app.use(cookieParser());
  app.use(express.json({ limit: "15mb" }));

  // Mount API routes
  app.use("/api", apiRouter);

  const isProd = serverEnv.isProd;

  if (!isProd) {
    app.get("/manifest.webmanifest", (_req, res) => {
      res.type("application/manifest+json").json({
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
      });
    });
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
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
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
