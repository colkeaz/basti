const { spawn } = require("node:child_process");
const { mkdirSync, existsSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { createServer } = require("node:net");
const { setTimeout: wait } = require("node:timers/promises");

const origin = "http://127.0.0.1:3000";

async function main() {
  const data = join(process.env.LOCALAPPDATA, "Basti", "data");
  mkdirSync(data, { recursive: true });
  const dbPath = join(data, "basti.db");
  const version = readFileSync(join(__dirname, "version.txt"), "utf8").trim();
  const marker = join(data, "version.txt");
  const previous = existsSync(marker) ? readFileSync(marker, "utf8").trim() : "";
  if (previous && previous !== version) {
    console.log("Backing up your notes before switching versions.");
  }
  const probe = createServer();
  await new Promise((resolve, reject) => probe.once("error", reject).listen(3000, "127.0.0.1", resolve));
  await new Promise((resolve) => probe.close(resolve));
  if (previous !== version && existsSync(dbPath)) {
    const Database = require("./node_modules/better-sqlite3");
    const db = new Database(dbPath, { readonly: true });
    try {
      await db.backup(join(data, `basti-before-${Date.now()}.db`));
    } finally {
      db.close();
    }
  }
  const temporaryPort = createServer();
  await new Promise((resolve, reject) => temporaryPort.once("error", reject).listen(0, "127.0.0.1", resolve));
  const aiPort = temporaryPort.address().port;
  await new Promise((resolve) => temporaryPort.close(resolve));
  const aiUrl = `http://127.0.0.1:${aiPort}`;
  const aiPath = join(__dirname, "ai", "ollama.exe");
  let ai;
  let closing = false;
  let restarts = 0;
  function startAI() {
    if (closing || !existsSync(aiPath)) return;
    ai = spawn(aiPath, ["serve"], { cwd: join(__dirname, "ai"), windowsHide: true, stdio: "ignore",
      env: { ...process.env, OLLAMA_HOST: "127.0.0.1:" + aiPort, OLLAMA_MODELS: join(__dirname, "ai", "models"),
        OLLAMA_NO_CLOUD: "1", OLLAMA_NOPRUNE: "1", OLLAMA_NUM_PARALLEL: "1",
        OLLAMA_CONTEXT_LENGTH: "8192" } });
    ai.on("error", () => console.error("Basti AI did not start."));
    ai.on("exit", () => {
      if (!closing && restarts++ < 2) setTimeout(startAI, 1200).unref();
    });
  }
  startAI();
  function stopAI() {
    closing = true;
    ai?.kill();
  }
  process.once("exit", stopAI);
  const server = spawn(process.execPath, [join(__dirname, "server.js")], {
    stdio: "inherit",
    env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: "3000", BASTI_LOCAL_RELEASE: "1",
      BASTI_DB_PATH: dbPath, NEXT_TELEMETRY_DISABLED: "1",
      BASTI_OLLAMA_BASE_URL: aiUrl, BASTI_OLLAMA_MODEL: "qwen3:4b" },
  });
  server.once("exit", stopAI);
  server.on("error", (error) => console.error(error.message));
  try {
    for (let i = 0; i < 50 && server.exitCode === null; i++) {
      const response = await fetch(origin + "/api/materials?limit=1", { signal: AbortSignal.timeout(1000) }).catch(() => undefined);
      if (response?.ok) {
        writeFileSync(marker, version + "\n");
        console.log(`Basti is ready at ${origin}. Keep this window open while studying.`);
        spawn("explorer.exe", [origin], { stdio: "ignore" }).on("error", () => {});
        return;
      }
      await wait(200);
    }
    throw new Error("Basti did not become ready.");
  } catch (error) {
    server.kill();
    throw error;
  }
}
main().catch((error) => {
  console.error(error.code === "EADDRINUSE" ? "Port 3000 is in use. Close the other local app and try again." : error.message);
  process.exitCode = 1;
});
