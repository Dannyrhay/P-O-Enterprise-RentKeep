import http from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { database, administrators } from "./backend/runtime.js";
import { makeAuth, credentials } from "./backend/railway-auth.js";
import { handleApi } from "./netlify/functions/api.mjs";
import reminders from "./netlify/functions/renewals.mjs";
const root = new URL("./dist/", import.meta.url);
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  woff2: "font/woff2",
  webmanifest: "application/manifest+json",
};
const MAX_FAILED_SIGN_INS = 60;
export function createApp({
  origin,
  auth = makeAuth(),
  db = database,
  getAdmins = administrators,
  // Reads the newest column too, so a deployment made before the schema was
  // updated never replaces a working one.
  ready = () =>
    db().query(
      "SELECT (SELECT digest FROM rentkeep.sessions LIMIT 0),(SELECT detail FROM rentkeep.operations LIMIT 0)",
    ),
}) {
  let failures = 0,
    windowEnd = 0;
  // Only wrong keys count, so a stranger cannot lock the administrators out.
  async function signIn(request) {
    try {
      return await auth.route(request, "/api/login");
    } catch (e) {
      if (e.status !== 401) throw e;
      if (Date.now() > windowEnd) {
        failures = 0;
        windowEnd = Date.now() + 60000;
      }
      if (++failures <= MAX_FAILED_SIGN_INS) throw e;
      return Response.json(
        {
          error:
            "Too many failed sign-in attempts. Check your key and try again in a minute.",
        },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
  }
  return http.createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; form-action 'self'",
      );
      try {
        const path = req.url.split("?")[0];
        if (path === "/healthz") {
          await ready();
          res.end("ready");
          return;
        }
        if (path === "/key-setup.html" || path === "/key-setup.js") {
          if (!["GET", "HEAD"].includes(req.method)) {
            res.writeHead(405).end();
            return;
          }
          await auth.verify(
            new Request(new URL(path, origin), { headers: req.headers }),
            getAdmins(),
          );
          const data = await readFile(
            new URL("./backend" + path, import.meta.url),
          );
          res.setHeader(
            "Content-Type",
            path.endsWith(".js") ? types.js : types.html,
          );
          res.end(req.method === "HEAD" ? undefined : data);
          return;
        }
        if (path.startsWith("/api/")) {
          if (
            ![
              "/api/login",
              "/api/logout",
              "/api/workspace",
              "/api/activity",
              "/api/device",
              "/api/test-reminder",
              "/api/commands",
            ].includes(path)
          ) {
            res.writeHead(404).end();
            return;
          }
          if (!["GET", "POST"].includes(req.method)) {
            res.writeHead(405).end();
            return;
          }
          if (req.method === "POST" && req.headers.origin !== origin) {
            res.writeHead(403).end();
            return;
          }
          const chunks = [];
          let size = 0;
          if (req.method === "POST")
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 24000) {
                res.writeHead(413).end();
                return;
              }
              chunks.push(chunk);
            }
          const request = new Request(new URL(path, origin), {
            method: req.method,
            headers: req.headers,
            body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
          });
          let out;
          if (path === "/api/login") out = await signIn(request);
          else if (path === "/api/logout") out = await auth.route(request, path);
          else
            out = await handleApi(request, {
              getDatabase: db,
              getAdmins,
              verify: auth.verify,
            });
          res.writeHead(out.status, Object.fromEntries(out.headers));
          res.end(Buffer.from(await out.arrayBuffer()));
          return;
        }
        if (!["GET", "HEAD"].includes(req.method)) {
          res.writeHead(405).end();
          return;
        }
        if (
          !/^\/[a-zA-Z0-9._/-]*$/.test(path) ||
          path.includes("..") ||
          path.includes("//")
        ) {
          res.writeHead(404).end();
          return;
        }
        const file = new URL(path === "/" ? "index.html" : path.slice(1), root);
        let data;
        try {
          data = await readFile(file);
        } catch {
          res.writeHead(404).end();
          return;
        }
        res.setHeader(
          "Content-Type",
          types[file.pathname.split(".").pop()] || "application/octet-stream",
        );
        res.setHeader(
          "Cache-Control",
          path.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        );
        res.end(req.method === "HEAD" ? undefined : data);
      } catch (e) {
        res
          .writeHead(e.status === 401 ? 401 : 503, {
            "Content-Type": "application/json",
          })
          .end(
            JSON.stringify({
              error:
                e.status === 401
                  ? "Sign in to continue."
                  : "Service unavailable.",
            }),
          );
      }
    },
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  credentials();
  const origin = new URL(
    process.env.PUBLIC_ORIGIN ||
      "https://" + (process.env.RAILWAY_PUBLIC_DOMAIN || ""),
  ).origin;
  if (!origin.startsWith("https://"))
    throw Error("A public HTTPS origin is required");
  const app = createApp({ origin });
  let running,
    closing = false;
  function tick() {
    if (closing || running) return;
    running = reminders()
      .catch(() =>
        console.error(
          "Reminder check failed; check database access and configuration.",
        ),
      )
      .finally(() => {
        running = null;
      });
  }
  const timer = setInterval(tick, 15 * 60 * 1000);
  app.listen(Number(process.env.PORT || 8080), "::", () => {
    console.log("RentKeep web service started.");
    tick();
  });
  function stop() {
    if (closing) return;
    closing = true;
    clearInterval(timer);
    app.close(async () => {
      await running;
      await database().end();
    });
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
