// Caxton AI server. Needs Node 18+, no packages.
const http = require("http"), fs = require("fs"), path = require("path");
const KEY = process.env.GROQ_API_KEY;
const MODEL = process.env.MODEL || "openai/gpt-oss-120b";
const PER_HOUR = 20, PER_DAY = 100; // shares the free allowance fairly
const BASE = "You are Caxton AI, a helpful assistant. Use fenced code blocks with a language tag. Otherwise write plain text. ";
const MODES = {
  "Ask": "Answer questions clearly and accurately.",
  "Code": "Help write, debug and explain code. Give complete runnable code.",
  "Website": "Build websites as one complete self-contained HTML file in a ```html block.",
  "Android app": "Build Android apps in Kotlin with Jetpack Compose. Give file paths, full code and Android Studio steps.",
  "System design": "Plan software systems: requirements, architecture, database, API, then code part by part."
};
const FILES = const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/logo.png": ["logo.png", "image/png"],
  "/google6b5e537cc72fb662.html": [
    "google6b5e537cc72fb662.html",
    "text/html; charset=utf-8"
  ]
};
const hits = new Map(); let total = 0;
setInterval(() => hits.clear(), 3600e3);
setInterval(() => (total = 0), 86400e3);
const fail = (res, code, msg) => { res.writeHead(code, { "Content-Type": "text/plain" }); res.end(msg); };

async function chat(req, res) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",").pop().trim();
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
  if (n > PER_HOUR || ++total > PER_DAY) return fail(res, 429, "Limit reached. Try again later.");
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > 100000) return fail(res, 413, "That is too long. Start a new chat."); }
  const { mode, messages } = JSON.parse(raw);
  const stop = new AbortController(); res.on("close", () => stop.abort());
  const list = messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }));
  // The free plan allows few tokens a minute, so drop old messages from long chats
  while (list.length > 1 && JSON.stringify(list).length > 8000) list.shift();
  const api = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", signal: stop.signal,
    headers: { authorization: "Bearer " + KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_completion_tokens: 4000, reasoning_effort: "low", stream: true,
      messages: [{ role: "system", content: BASE + (MODES[mode] || MODES.Ask) }, ...list] })
  });
  if (!api.ok) { console.error(api.status, await api.text()); return fail(res, 502, api.status === 429 || api.status === 413 ? "The free limit is reached. Wait a minute or start a new chat." : "Caxton AI could not answer. Check the server log."); }
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  const dec = new TextDecoder(); let buf = "";
  for await (const chunk of api.body) {
    buf += dec.decode(chunk, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:") || line.includes("[DONE]")) continue;
      const ev = JSON.parse(line.slice(5));
      const text = ev.choices?.[0]?.delta?.content;
      if (text) res.write(text);
    }
  }
  res.end();
}

if (!KEY) { console.error("Set GROQ_API_KEY first."); process.exit(1); }
http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/chat")
    return chat(req, res).catch(e => { console.error(e.message); res.headersSent ? res.end() : fail(res, 500, "Something went wrong. Try again."); });
  const file = FILES[req.url.split("?")[0]];
  if (!file) return fail(res, 404, "Not found");
  res.writeHead(200, { "Content-Type": file[1] });
  fs.createReadStream(path.join(__dirname, "public", file[0])).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log("Caxton AI is running on port " + (process.env.PORT || 3000)));
