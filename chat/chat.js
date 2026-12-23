import { liteReply } from "./lite.js";

const $ = (id) => document.getElementById(id);
const store = {
  get chats() { try { return JSON.parse(localStorage.getItem("gravion-chats") || "[]"); } catch { return []; } },
  set chats(v) { localStorage.setItem("gravion-chats", JSON.stringify(v.slice(0, 30))); },
  get cfg() { try { return JSON.parse(localStorage.getItem("gravion-cfg") || "{}"); } catch { return {}; } },
  set cfg(v) { localStorage.setItem("gravion-cfg", JSON.stringify(v)); },
};
let currentId = null;
let busy = false;

const SUGGESTIONS = ["IDOR vs BOLA samjhao", "Secure password reset flow", "Bug bounty report structure",
  "17*24+13", "sha256 gravion", "password 20", "Gravion AI kya hai?"];

function esc(s) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function renderMd(text) {
  return esc(text)
    .replace(/```(\w*)\n([\s\S]*?)```/g, (_, _l, code) => `<pre><code>${code}</code></pre>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener" style="color:#00d4ff">$1</a>');
}

function addMsg(role, text) {
  $("hero").style.display = "none";
  const el = document.createElement("div");
  el.className = `msg ${role}`;
  el.innerHTML = `<div class="avatar">${role === "user" ? "You"[0] : "G"}</div>
    <div class="body"></div>`;
  const body = el.querySelector(".body");
  body.innerHTML = renderMd(text);
  if (role === "ai") {
    const copy = document.createElement("button");
    copy.className = "copy"; copy.textContent = "Copy";
    copy.onclick = () => { navigator.clipboard.writeText(text); copy.textContent = "Copied"; setTimeout(() => copy.textContent = "Copy", 1200); };
    el.appendChild(copy);
  }
  $("messages").appendChild(el);
  $("chat").scrollTop = $("chat").scrollHeight;
  return body;
}

function saveChat(userText, aiText) {
  const chats = store.chats;
  let chat = chats.find((c) => c.id === currentId);
  if (!chat) { chat = { id: Date.now(), title: userText.slice(0, 42), msgs: [] }; currentId = chat.id; chats.unshift(chat); }
  chat.msgs.push(["user", userText], ["ai", aiText]);
  store.chats = chats;
  renderHistory();
}

function renderHistory() {
  $("history").innerHTML = "";
  for (const c of store.chats) {
    const b = document.createElement("button");
    b.textContent = c.title; b.className = c.id === currentId ? "active" : "";
    b.onclick = () => {
      currentId = c.id; $("messages").innerHTML = ""; $("hero").style.display = "none";
      c.msgs.forEach(([r, t]) => addMsg(r, t)); renderHistory();
      $("sidebar").classList.remove("open");
    };
    $("history").appendChild(b);
  }
}

async function streamInto(body, fullText) {
  const words = fullText.split(/(?<=\s)/);
  let shown = "";
  for (const w of words) {
    shown += w;
    body.innerHTML = renderMd(shown);
    $("chat").scrollTop = $("chat").scrollHeight;
    await new Promise((r) => setTimeout(r, 12));
  }
  body.innerHTML = renderMd(fullText);
}

async function byokReply(messages, tier) {
  const cfg = store.cfg;
  const modelName = tier === "max" ? cfg.max : cfg.pro;
  if (!cfg.endpoint || !cfg.key || !modelName) {
    return "Gravion " + (tier === "max" ? "Max" : "Pro") + " needs your own API key. Open Settings (⚙ top-right), add your endpoint, key and model name — it stays in this browser only. Or switch back to **Gravion Lite**, which is free and needs no key.";
  }
  const res = await fetch(cfg.endpoint.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({ model: modelName, stream: false,
      messages: [{ role: "system", content: "You are Gravion AI, a helpful assistant by Priyanshu Kumar Thakur." }, ...messages] }),
  });
  if (!res.ok) throw new Error(`API returned ${res.status}. Check endpoint, key and model name in Settings.`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "(empty response)";
}

async function send(text) {
  text = (text ?? $("input").value).trim();
  if (!text || busy) return;
  busy = true; $("send").disabled = true; $("input").value = ""; autoGrow();
  addMsg("user", text);
  const body = addMsg("ai", "…");
  body.classList.add("typing");
  try {
    const tier = $("model").value;
    let reply;
    if (tier === "lite") reply = await liteReply(text);
    else {
      const chat = store.chats.find((c) => c.id === currentId);
      const history = (chat?.msgs || []).slice(-12).map(([r, t]) => ({ role: r === "user" ? "user" : "assistant", content: t }));
      reply = await byokReply([...history, { role: "user", content: text }], tier);
    }
    body.classList.remove("typing");
    await streamInto(body, reply);
    saveChat(text, reply);
  } catch (err) {
    body.classList.remove("typing");
    body.innerHTML = renderMd("⚠ " + err.message);
  } finally { busy = false; $("send").disabled = false; $("input").focus(); }
}

function autoGrow() { const i = $("input"); i.style.height = "auto"; i.style.height = Math.min(160, i.scrollHeight) + "px"; }

$("send").onclick = () => send();
$("input").addEventListener("input", autoGrow);
$("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
$("newChat").onclick = () => { currentId = null; $("messages").innerHTML = ""; $("hero").style.display = ""; renderHistory(); $("sidebar").classList.remove("open"); };
$("menuBtn").onclick = () => $("sidebar").classList.toggle("open");
$("model").onchange = () => { $("modeBadge").textContent = $("model").value === "lite" ? "No sign-in" : "Your API key"; };
for (const s of SUGGESTIONS) {
  const b = document.createElement("button"); b.textContent = s; b.onclick = () => send(s);
  $("chips").appendChild(b);
}
$("settingsBtn").onclick = () => {
  const cfg = store.cfg;
  $("cfgEndpoint").value = cfg.endpoint || ""; $("cfgKey").value = cfg.key || "";
  $("cfgPro").value = cfg.pro || ""; $("cfgMax").value = cfg.max || "";
  $("settings").showModal();
};
$("cfgSave").onclick = () => {
  store.cfg = { endpoint: $("cfgEndpoint").value.trim(), key: $("cfgKey").value.trim(),
    pro: $("cfgPro").value.trim(), max: $("cfgMax").value.trim() };
};
renderHistory();
