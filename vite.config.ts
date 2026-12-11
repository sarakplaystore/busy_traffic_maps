import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Runs the Vercel functions in `api/` behind the dev server so `npm run dev`
 * exercises the exact same server code (and env vars from `.env`) as
 * production. No keys are needed at all: the Live (Waze) view and the open
 * services (weather/holidays/routing) run keyless; typed traffic panels only
 * activate if `.env` carries TOMTOM_API_KEY / HERE_API_KEY.
 */
function apiDevServer(): Plugin {
  return {
    name: "vercel-api-dev",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith("/api/")) {
          next();
          return;
        }
        const name = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "").replace(/\.ts$/, "");
        const file = path.join(rootDir, "api", `${name}.ts`);
        if (!name || !existsSync(file)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: `unknown endpoint /api/${name}` }));
          return;
        }
        try {
          const mod = await server.ssrLoadModule(file);
          const handler = mod.default as
            | ((req: unknown, res: unknown) => Promise<void> | void)
            | undefined;
          if (typeof handler !== "function") {
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: `no handler in api/${name}.ts` }));
            return;
          }
          const query: Record<string, string> = {};
          for (const [k, v] of url.searchParams.entries()) query[k] = v;
          const shim = {
            status(code: number) {
              res.statusCode = code;
              return shim;
            },
            setHeader(k: string, v: string) {
              res.setHeader(k, v);
            },
            json(body: unknown) {
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify(body));
            },
            end() {
              res.end();
            },
          };
          await handler({ method: req.method, query, url: req.url }, shim);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({ error: err instanceof Error ? err.message : "api handler failed" }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiDevServer()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    allowedHosts: true,
  },
});
