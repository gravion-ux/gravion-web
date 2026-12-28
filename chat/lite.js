// Gravion Lite — a real in-browser engine. No server, no key, no tracking.
// Answers from a built-in knowledge base and runs local tools (math,
// hashing, encoding, text stats). For open-ended AI chat, Gravion Pro/Max
// connect to the visitor's own API key (BYOK) from chat.js.

const KB = [
  { k: ["idor", "bola"], a: "**IDOR vs BOLA**\n\n- **IDOR** (Insecure Direct Object Reference) is the broad flaw: a user-controlled reference (id, filename, key) reaches another user's object without an ownership check. Example: changing `/invoice?id=1002` to `1003` shows someone else's invoice.\n- **BOLA** (Broken Object Level Authorization) is the API name for the same root cause: an endpoint accepts an object ID and never verifies the caller owns it. Example: `GET /api/users/123/orders` with your token returns user 123's orders.\n\nFix: check ownership on every object access, server-side, every time." },
  { k: ["xss", "cross-site scripting", "cross site scripting"], a: "**XSS (Cross-Site Scripting)** — attacker script runs in a victim's browser in your site's origin.\n\nTypes: **Stored** (saved in DB, fires for every visitor), **Reflected** (in the URL/response), **DOM** (unsafe JS sinks like `innerHTML`).\n\nFix: context-aware output encoding, never insert untrusted data with `innerHTML`, use `textContent`, and add a strict Content-Security-Policy as defence in depth." },
  { k: ["sql injection", "sqli"], a: "**SQL Injection** — untrusted input changes the structure of a SQL query.\n\nFix: parameterized queries / prepared statements everywhere, least-privilege DB user, and never build queries by string concatenation. Input validation is a second layer, not the fix." },
  { k: ["csrf"], a: "**CSRF (Cross-Site Request Forgery)** — a malicious site makes your logged-in browser send a state-changing request.\n\nFix: anti-CSRF tokens on state-changing forms, `SameSite=Lax/Strict` cookies, and re-authentication for sensitive actions." },
  { k: ["ssrf"], a: "**SSRF (Server-Side Request Forgery)** — the server fetches an attacker-chosen URL, reaching internal services or cloud metadata.\n\nFix: allowlist hosts/schemes, block private IP ranges after DNS resolution, disable redirects to internal targets, and never return raw internal responses." },
  { k: ["jwt"], a: "**JWT safety checklist**\n\n- Pin the algorithm — never accept `none` or let the token choose.\n- Verify signature, `exp`, `iss`, `aud` on every request.\n- Short expiry + refresh rotation; store refresh tokens httpOnly.\n- Never put secrets in the payload — it is only base64, not encrypted." },
  { k: ["password reset", "forgot password"], a: "**Secure password reset flow**\n\n1. Always show the same message whether the email exists or not.\n2. Token: high-entropy, stored hashed, single-use, 15-60 minute expiry.\n3. Rate-limit requests per account and IP.\n4. After reset: revoke all sessions, notify the user by email.\n5. Hash passwords with Argon2id or bcrypt." },
  { k: ["bug bounty", "report structure", "bounty report"], a: "**A report that gets paid**\n\n1. **Title** — bug class + affected asset in one line.\n2. **Summary** — what breaks, who is affected.\n3. **Steps to reproduce** — exact, minimal, with raw requests.\n4. **Proof** — real capture showing impact, not just theory.\n5. **Impact** — money, data or control consequence, honestly stated.\n6. **Fix** — the concrete patch.\n\nQuality over count: one confirmed Medium with real impact beats ten hardening notes. Dedupe first, always." },
  { k: ["gravion ai", "gravion"], a: "**Gravion AI** is a modular AI platform by Priyanshu Kumar Thakur — chat, support, coder, website builder, media and security modules in four tiers over Gravion's own model registry. It runs locally or on your own API key, with a signed-licensing core and tamper-evident audit.\n\n- Code: https://github.com/gravion-ux/gravion-ai\n- This chat: Gravion Lite runs fully in your browser; Gravion Pro/Max connect to your own API key." },
  { k: ["who made", "who built", "creator", "priyanshu"], a: "Gravion AI is built by **Priyanshu Kumar Thakur** (gravion-ux) — penetration tester, bug bounty researcher with 18 vendor changelog credits, and builder of 68 open-source projects.\n\nPortfolio: https://gravion-ux.github.io/portfolio/" },
  { k: ["owasp"], a: "**OWASP Top 10 (web)** — Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Security Misconfiguration, Vulnerable Components, Auth Failures, Integrity Failures, Logging Failures, SSRF.\n\nFor APIs, object-level authorization (BOLA) is #1 — most paid bugs live in access control, not exotic payloads." },
  { k: ["hello", "hi", "hey", "namaste"], a: "Namaste, main **Gravion** hoon, Priyanshu khud. Ye **Gravion Lite** hai, running entirely in your browser — no sign-in, nothing leaves this device.\n\nTry me: ask about IDOR, XSS or bug bounty reports, type a calculation like `17*24+13`, or use a tool: `sha256 hello`, `base64 encode hello`, `password 20`, `words <your text>`.\n\nFor open-ended AI chat, switch to **Gravion Pro** and add your own API key in Settings." },
];

export function evaluateMath(expr) {
  const clean = String(expr).replace(/\s+/g, "");
  if (!/^[0-9+\-*/().%]+$/.test(clean) || !/[0-9]/.test(clean) || !/[+\-*/%]/.test(clean)) return null;
  try {
    const value = Function(`"use strict"; return (${clean})`)();
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.round(value * 1e10) / 1e10;
  } catch { return null; }
}

export function wordStats(text) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const sentences = (text.match(/[.!?]+/g) || []).length;
  return { words, chars: text.length, sentences, readingMinutes: Math.max(1, Math.round(words / 200)) };
}

export function makePassword(length = 20) {
  const n = Math.min(64, Math.max(8, length | 0 || 20));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint8Array(n);
  if ((globalThis.crypto || {}).getRandomValues) crypto.getRandomValues(bytes);
  else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function base64(text, decode = false) {
  if (decode) return decodeURIComponent(escape(atob(text.trim())));
  return btoa(unescape(encodeURIComponent(text)));
}

export async function liteReply(input) {
  const text = String(input || "").trim();
  const lower = text.toLowerCase();
  if (!text) return "Type something and I'll answer — a question, a calculation, or a tool command.";
  let m;
  if ((m = lower.match(/^sha256\s+(.+)$/s))) return `SHA-256 of \`${m[1].trim()}\`:\n\n\`${await sha256Hex(m[1].trim())}\``;
  if ((m = text.match(/^base64\s+encode\s+(.+)$/is))) return `\`${base64(m[1].trim())}\``;
  if ((m = text.match(/^base64\s+decode\s+(.+)$/is))) {
    try { return base64(m[1].trim(), true); } catch { return "That is not valid base64."; }
  }
  if ((m = lower.match(/^password(?:\s+(\d+))?$/))) return `Here is a strong password (generated locally, never sent anywhere):\n\n\`${makePassword(m[1] ? +m[1] : 20)}\``;
  if ((m = text.match(/^words?\s+(.+)$/is))) {
    const s = wordStats(m[1]);
    return `**${s.words}** words · **${s.chars}** characters · **${s.sentences}** sentences · ~${s.readingMinutes} min read`;
  }
  if ((m = text.match(/^json\s+(.+)$/is))) {
    try { return "```json\n" + JSON.stringify(JSON.parse(m[1]), null, 2) + "\n```"; }
    catch { return "That JSON does not parse — check commas and quotes."; }
  }
  const math = evaluateMath(text.replace(/^(what is|calculate|calc)\s+/i, "").replace(/\?$/, ""));
  if (math !== null) return `**${math}**`;
  for (const entry of KB) if (entry.k.some((key) => lower.includes(key))) return entry.a;
  return "I'm **Gravion Lite** — I run fully in your browser with a built-in security & Gravion knowledge base plus local tools, so I can't answer open-ended questions yet.\n\nTry: `IDOR vs BOLA`, `secure password reset`, `17*24+13`, `sha256 hello`, `password 20`.\n\nFor full AI chat, switch to **Gravion Pro** above and add your own API key in Settings — your key stays in your browser.";
}
