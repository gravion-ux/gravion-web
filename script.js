// Gravion Web page logic — the real engine behind the agents.
// Manual UI and agent actions call the same methods, so both follow one
// set of rules. Everything stays in the visitor's browser (localStorage);
// nothing is sent to a server.
//
// What is real here:
//  - Planner: detects the goal's domain + timeframe, builds dated
//    milestones with a safety note per step, persists the plan, and
//    tracks step completion / progress %.
//  - Memory keeper: structured notes (id, tags, pin, timestamp),
//    migration from the old string format, ranked keyword search.
//  - Safety gate: classifies any action text by risk (delete / pay /
//    password / send / read), and every mutation is appended to a
//    checksum-chained audit log the visitor can verify.
//  - Daily brief, JSON export/import with validation.
const NOTES_KEY = "gravion-web-notes-v2";
const LEGACY_KEY = "gravion-web-notes-v1";
const PLANS_KEY = "gravion-web-plans-v1";
const AUDIT_KEY = "gravion-web-audit-v1";
const MAX_NOTES = 200;
const MAX_PLANS = 20;

let seq = 0;
const uid = (p) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

// FNV-1a checksum — tamper-evident chain, honestly not cryptography.
export function checksum(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const DOMAINS = [
  { id: "security", match: /security|audit|pentest|vulnerab|bug bounty|hacking|ctf/i,
    phases: ["Scope it: written permission, targets in/out, rules of engagement",
      "Map the surface: assets, endpoints, roles, trust boundaries",
      "Test high-value classes first: access control, auth, injection, upload",
      "Verify every finding twice; write PoC + impact + fix",
      "Report privately, retest the fix, close the loop"] },
  { id: "exam", match: /exam|test|interview|certification|bsc|paper/i,
    phases: ["List the syllabus and mark what you already know",
      "Weak topics first: one deep session per topic",
      "Timed mock under real conditions; log every mistake",
      "Fix the mistake log; second mock, compare scores",
      "Light revision + sleep; walk in calm"] },
  { id: "learn", match: /learn|study|python|javascript|coding|language|skill|course/i,
    phases: ["Set up the environment and finish the first tutorial end-to-end",
      "Daily reps: one small exercise, every day, no zero days",
      "Build one real project that uses everything so far",
      "Teach it back: write notes as if explaining to a friend",
      "Review gaps, pick the next level, repeat"] },
  { id: "build", match: /build|app|website|product|launch|ship|startup|bot|agent/i,
    phases: ["Write the one-page spec: who, what, done means what",
      "Smallest working version first — ugly is fine, broken is not",
      "Put it in front of one real user; watch, don't explain",
      "Fix the top three blockers they hit",
      "Ship publicly, collect feedback, iterate weekly"] },
  { id: "fitness", match: /fitness|weight|gym|run|health|muscle|diet/i,
    phases: ["Baseline: measure today honestly (weight, reps, photos)",
      "Simple repeatable routine you can do on a bad day",
      "Progressive overload: add a little every week",
      "Sleep + protein: recovery is where gains happen",
      "Re-measure, adjust one variable, continue"] },
  { id: "business", match: /business|money|client|freelance|sales|revenue|earn|job/i,
    phases: ["Name the buyer and the painful problem you solve",
      "One offer, one price, one page that explains it",
      "Outreach daily: real conversations, not spam",
      "Deliver the first win fast; ask for a testimonial",
      "Raise price, productise, repeat what worked"] },
];
DOMAINS.push(
  { id: "content", match: /video|reel|youtube|content|channel|audience/i,
    phases: ["Pick one viewer and one painful question they search for",
      "Script the hook first: result in the first 3 seconds",
      "Shoot rough, edit tight: captions synced, no dead air",
      "Publish, pin a question, reply to every early comment",
      "Read retention, remake the winner better"] },
  { id: "travel", match: /travel|trip|visa|flight|hotel|tour/i,
    phases: ["Fix dates, budget ceiling and must-see list",
      "Documents first: passport, visa, insurance, copies offline",
      "Book refundable transport and stay near transit",
      "Day-wise rough route with one anchor per day",
      "Pack light, money split in two places, share itinerary"] },
);
const GENERIC = ["Define done: what finished looks like, in one sentence",
  "List what you already have: time, tools, budget, people",
  "Do the smallest first piece today and note the result",
  "Review, fix the biggest blocker, repeat",
  "Save what worked so the next plan starts smarter"];

export function parseEffort(text) {
  const m = String(text).match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)\s*(a day|per day|daily)?/i);
  if (!m) return { minutesPerDay: 60, label: "about 1 hour a day" };
  let mins = parseFloat(m[1]) * (/hour|hr/i.test(m[2]) ? 60 : 1);
  mins = Math.min(720, Math.max(10, Math.round(mins)));
  return { minutesPerDay: mins, label: mins >= 60 ? `about ${+(mins/60).toFixed(1)} hours a day` : `about ${mins} minutes a day` };
}

export function summarizeRepos(repos) {
  const list = Array.isArray(repos) ? repos.filter((r) => r && !r.fork) : [];
  return {
    authored: list.length,
    stars: list.reduce((n, r) => n + (r.stargazers_count || 0), 0),
    latest: list.slice().sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0,5).map((r)=>({ name:r.name, url:r.html_url, stars:r.stargazers_count||0,
        language:r.language||"", updated:String(r.updated_at||"").slice(0,10) })),
  };
}

export function parseDays(text) {
  const m = String(text).match(/(\d+)\s*(day|week|month)/i);
  if (!m) return 14;
  const n = Math.min(365, Math.max(1, parseInt(m[1], 10)));
  return m[2].toLowerCase() === "week" ? n * 7 : m[2].toLowerCase() === "month" ? n * 30 : n;
}

const RISK_RULES = [
  { level: "irreversible", re: /delete|erase|wipe|destroy|format|drop\s+(table|database)/i, why: "destroys data permanently" },
  { level: "financial", re: /pay|payment|buy|purchase|transfer money|checkout|refund/i, why: "moves money" },
  { level: "credential", re: /password|otp|api key|secret|token|login as/i, why: "touches credentials" },
  { level: "external-send", re: /send (an? )?(email|message)|post publicly|publish|tweet/i, why: "leaves this page and cannot be unsent" },
  { level: "write", re: /save|remember|create|update|edit|add/i, why: "changes saved data (reversible)" },
];

export class GravionPage {
  static CAPABILITIES = [
    { id: "plan", name: "Plan a goal", detail: "Domain-aware dated milestones with progress tracking." },
    { id: "remember", name: "Remember notes", detail: "Tagged, pinned, searchable notes in this browser only." },
    { id: "brief", name: "Daily brief", detail: "Today's due steps, pinned notes and progress in one view." },
    { id: "safety", name: "Safety gate", detail: "Risk-classifies actions; deletes only after you confirm; checksum-chained audit log." },
    { id: "export", name: "Export / import", detail: "Your data as JSON — take it anywhere, bring it back." },
    { id: "explain", name: "Explain this site", detail: "Describe the agent network and what each agent may do." },
  ];

  constructor(storage) {
    this.storage = storage || null;
    this.notes = this.loadNotes();
    this.plans = this.loadJson(PLANS_KEY, []);
    this.audit = this.loadJson(AUDIT_KEY, []);
    this.version = 0;
  }

  loadJson(key, fallback) {
    try {
      const raw = this.storage ? this.storage.getItem(key) : null;
      const parsed = raw ? JSON.parse(raw) : fallback;
      return Array.isArray(parsed) ? parsed : fallback;
    } catch { return fallback; }
  }

  loadNotes() {
    const v2 = this.loadJson(NOTES_KEY, null);
    if (v2) return v2.filter((n) => n && typeof n.text === "string");
    // Migrate legacy plain-string notes.
    return this.loadJson(LEGACY_KEY, [])
      .filter((n) => typeof n === "string")
      .map((text) => this.makeNote(text));
  }

  makeNote(text) {
    const tags = [...new Set((text.match(/#([\p{L}\p{N}_-]+)/gu) || []).map((t) => t.slice(1).toLowerCase()))];
    return { id: uid("note"), text, tags, pinned: false, createdAt: new Date().toISOString() };
  }

  persist() {
    try {
      if (!this.storage) return;
      this.storage.setItem(NOTES_KEY, JSON.stringify(this.notes));
      this.storage.setItem(PLANS_KEY, JSON.stringify(this.plans));
      this.storage.setItem(AUDIT_KEY, JSON.stringify(this.audit.slice(-200)));
    } catch {}
  }

  logAudit(action, detail) {
    const prev = this.audit.length ? this.audit[this.audit.length - 1].hash : "genesis";
    const entry = { at: new Date().toISOString(), action, detail: String(detail).slice(0, 160), prev };
    entry.hash = checksum(prev + entry.at + action + entry.detail);
    this.audit.push(entry);
    return entry;
  }

  verifyAudit() {
    let prev = "genesis";
    for (const e of this.audit) {
      if (e.prev !== prev) return { ok: false, brokenAt: e.at };
      if (e.hash !== checksum(e.prev + e.at + e.action + e.detail)) return { ok: false, brokenAt: e.at };
      prev = e.hash;
    }
    return { ok: true, entries: this.audit.length };
  }

  classifyRisk(text) {
    const t = String(text || "");
    for (const rule of RISK_RULES) {
      if (rule.re.test(t)) {
        return { ok: true, level: rule.level, why: rule.why,
          requiresConfirmation: ["irreversible", "financial", "credential", "external-send"].includes(rule.level),
          allowedHere: !["financial", "credential"].includes(rule.level) };
      }
    }
    return { ok: true, level: "read", why: "only reads information", requiresConfirmation: false, allowedHere: true };
  }

  getState() {
    return {
      site: "Gravion Web",
      author: "Priyanshu Kumar Thakur",
      capabilities: GravionPage.CAPABILITIES,
      agents: ["gravion_assistant", "planner", "memory_keeper", "safety_gate"],
      notes: this.notes.map((n) => n.text),
      noteDetails: this.notes,
      noteCount: this.notes.length,
      plans: this.plans.map((p) => ({ id: p.id, goal: p.goal, domain: p.domain, days: p.days,
        progress: this.planProgress(p), steps: p.steps })),
      auditEntries: this.audit.length,
      auditValid: this.verifyAudit().ok,
      version: this.version,
      cannotDo: ["send email", "make payments", "book or buy anything", "read other visitors' data"],
    };
  }

  planProgress(plan) {
    if (!plan.steps.length) return 0;
    return Math.round((plan.steps.filter((s) => s.done).length / plan.steps.length) * 100);
  }

  makePlan(goal) {
    const text = String(goal || "").trim();
    if (!text) return { ok: false, reason: "A goal is needed to make a plan.", field: "goal" };
    if (text.length > 300) return { ok: false, reason: "Keep the goal under 300 characters.", field: "goal" };
    const domain = DOMAINS.find((d) => d.match.test(text));
    const phases = domain ? domain.phases : GENERIC;
    const days = parseDays(text);
    const effort = parseEffort(text);
    const today = new Date();
    const steps = phases.map((action, i) => {
      const day = Math.max(1, Math.round(((i + 1) / phases.length) * days));
      const due = new Date(today.getTime() + (day - 1) * 86400000);
      return { id: uid("step"), step: i + 1, action, day,
        due: due.toISOString().slice(0, 10),
        effort: effort.label,
        deliverable: i === phases.length - 1 ? "finished result you can show" : "visible progress you can point to",
        check: "done only when you can show it, not when you feel it",
        safety: i === 0 ? "read-only" : "visitor acts", done: false };
    });
    const plan = { id: uid("plan"), goal: text, domain: domain ? domain.id : "general",
      days, effort, createdAt: today.toISOString(), steps };
    this.plans = [plan, ...this.plans].slice(0, MAX_PLANS);
    this.version += 1;
    this.logAudit("make_plan", text);
    this.persist();
    this.render();
    return { ok: true, planId: plan.id, goal: text, domain: plan.domain, days, effort,
      firstActionToday: steps[0].action, steps };
  }

  completeStep(planId, stepId) {
    const plan = this.plans.find((p) => p.id === planId) || this.plans[0];
    if (!plan) return { ok: false, reason: "No plan yet. Make a plan first." };
    const step = plan.steps.find((s) => s.id === stepId) || plan.steps.find((s) => !s.done);
    if (!step) return { ok: false, reason: "All steps are already done. 🎉" };
    step.done = true;
    this.version += 1;
    this.logAudit("complete_step", `${plan.goal} :: ${step.action}`);
    this.persist();
    this.render();
    return { ok: true, planId: plan.id, completed: step.action, progress: this.planProgress(plan),
      next: (plan.steps.find((s) => !s.done) || {}).action || null };
  }

  saveNote(text) {
    const note = String(text || "").trim();
    if (!note) return { ok: false, reason: "The note is empty.", field: "text" };
    if (note.length > 500) return { ok: false, reason: "Keep notes under 500 characters.", field: "text" };
    if (this.notes.length >= MAX_NOTES) return { ok: false, reason: `Note limit reached (${MAX_NOTES}). Forget old notes first.` };
    const saved = this.makeNote(note);
    this.notes.push(saved);
    this.version += 1;
    this.logAudit("save_note", note);
    this.persist();
    this.render();
    return { ok: true, saved: note, id: saved.id, tags: saved.tags, noteCount: this.notes.length, version: this.version };
  }

  searchNotes(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return { ok: false, reason: "Give a word or #tag to search." };
    const terms = q.replace(/^#/, "").split(/\s+/);
    const scored = this.notes.map((n) => {
      const hay = (n.text + " " + n.tags.join(" ")).toLowerCase();
      const score = terms.reduce((s, t) => s + (hay.includes(t) ? 1 : 0), 0) + (n.pinned ? 0.5 : 0);
      return { note: n, score };
    }).filter((x) => x.score >= terms.length || (x.score > 0 && terms.length === 1))
      .sort((a, b) => b.score - a.score);
    return { ok: true, query: q, count: scored.length,
      results: scored.map((x) => ({ id: x.note.id, text: x.note.text, tags: x.note.tags, pinned: x.note.pinned })) };
  }

  togglePin(id) {
    const note = this.notes.find((n) => n.id === id);
    if (!note) return { ok: false, reason: "Note not found." };
    note.pinned = !note.pinned;
    this.version += 1;
    this.persist();
    this.render();
    return { ok: true, id, pinned: note.pinned };
  }

  dailyBrief() {
    const today = new Date().toISOString().slice(0, 10);
    const due = [];
    for (const p of this.plans) {
      for (const s of p.steps) if (!s.done && s.due <= today) due.push({ goal: p.goal, action: s.action, due: s.due });
    }
    return { ok: true, date: today, dueToday: due,
      pinnedNotes: this.notes.filter((n) => n.pinned).map((n) => n.text),
      plans: this.plans.map((p) => ({ goal: p.goal, progress: this.planProgress(p) })),
      noteCount: this.notes.length, auditValid: this.verifyAudit().ok };
  }

  exportData() {
    return { ok: true, exportedAt: new Date().toISOString(),
      data: { app: "gravion-web", version: 2, notes: this.notes, plans: this.plans } };
  }

  importData(data) {
    if (!data || data.app !== "gravion-web" || !Array.isArray(data.notes)) {
      return { ok: false, reason: "That is not a Gravion Web export." };
    }
    const notes = data.notes.filter((n) => n && typeof n.text === "string" && n.text.length <= 500)
      .slice(0, MAX_NOTES).map((n) => ({ id: uid("note"), text: n.text,
        tags: Array.isArray(n.tags) ? n.tags.slice(0, 10) : [], pinned: !!n.pinned,
        createdAt: n.createdAt || new Date().toISOString() }));
    this.notes = notes;
    this.plans = Array.isArray(data.plans) ? data.plans.slice(0, MAX_PLANS) : [];
    this.version += 1;
    this.logAudit("import_data", `${notes.length} notes, ${this.plans.length} plans`);
    this.persist();
    this.render();
    return { ok: true, importedNotes: notes.length, importedPlans: this.plans.length, version: this.version };
  }

  checkClear(args) {
    if (!args || args.expectedVersion !== this.version) {
      return { ok: false, reason: "Notes changed since they were read. Read the state again first." };
    }
    if (this.notes.length === 0) return { ok: false, reason: "There are no notes to delete." };
    return { ok: true, noteCount: this.notes.length, version: this.version };
  }

  clearNotes(args) {
    const check = this.checkClear(args);
    if (!check.ok) return check;
    const removed = this.notes.length;
    this.notes = [];
    this.version += 1;
    this.logAudit("clear_notes", `${removed} notes deleted after confirmation`);
    this.persist();
    this.render();
    return { ok: true, removed, noteCount: 0, version: this.version };
  }

  render() {
    if (typeof document === "undefined") return;
    const list = document.querySelector("#notes-list");
    if (list) {
      const sorted = [...this.notes].sort((a, b) => (b.pinned - a.pinned) || b.createdAt.localeCompare(a.createdAt));
      list.replaceChildren(...sorted.map((note) => {
        const li = document.createElement("li");
        const span = document.createElement("span");
        span.textContent = (note.pinned ? "📌 " : "") + note.text +
          (note.tags.length ? "  " + note.tags.map((t) => "#" + t).join(" ") : "");
        const pin = document.createElement("button");
        pin.type = "button"; pin.className = "mini"; pin.textContent = note.pinned ? "Unpin" : "Pin";
        pin.addEventListener("click", () => App.page.togglePin(note.id));
        li.append(span, pin);
        return li;
      }));
      const empty = document.querySelector("#notes-empty");
      if (empty) empty.hidden = this.notes.length > 0;
    }
    const planBox = document.querySelector("#plan-out");
    const plan = this.plans[0];
    if (planBox && plan && !planBox.dataset.manual) {
      planBox.replaceChildren(...plan.steps.map((s) => {
        const li = document.createElement("li");
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox"; box.checked = s.done;
        box.addEventListener("change", () => { if (box.checked) App.page.completeStep(plan.id, s.id); });
        const span = document.createElement("span");
        span.textContent = ` Day ${s.day} (${s.due}): ${s.action}` + (s.effort ? ` — ${s.effort}` : "");
        if (s.done) span.style.textDecoration = "line-through";
        label.append(box, span);
        li.append(label);
        return li;
      }));
      const bar = document.querySelector("#plan-progress");
      if (bar) bar.textContent = `${plan.goal} — ${this.planProgress(plan)}% done (${plan.domain}, ${plan.days} days)`;
    }
    const brief = document.querySelector("#brief-out");
    if (brief) {
      const b = this.dailyBrief();
      brief.textContent = b.dueToday.length
        ? `Due now: ${b.dueToday.map((d) => d.action).join(" · ")}`
        : "Nothing due today. Make a plan or save a note to begin.";
    }
    const audit = document.querySelector("#audit-out");
    if (audit) {
      const v = this.verifyAudit();
      audit.textContent = `Audit log: ${this.audit.length} entries · chain ${v.ok ? "valid ✓" : "BROKEN ✗"}`;
    }
  }
}

export class App {
  static page = new GravionPage(typeof localStorage !== "undefined" ? localStorage : null);
}

if (typeof document !== "undefined") {
  const wire = () => {
    App.page.render();
    document.querySelector("#note-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = document.querySelector("#note-input");
      const result = App.page.saveNote(input.value);
      document.querySelector("#note-status").textContent = result.ok ? "Saved in this browser." : result.reason;
      if (result.ok) input.value = "";
    });
    document.querySelector("#plan-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const goal = document.querySelector("#goal-input").value;
      const out = document.querySelector("#plan-out");
      delete out.dataset.manual;
      const plan = App.page.makePlan(goal);
      if (!plan.ok) {
        out.dataset.manual = "1";
        out.replaceChildren(Object.assign(document.createElement("li"), { textContent: plan.reason }));
      }
    });
    document.querySelector("#search-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const q = document.querySelector("#search-input").value;
      const r = App.page.searchNotes(q);
      const out = document.querySelector("#search-out");
      out.replaceChildren(...(r.ok && r.results.length
        ? r.results.map((x) => Object.assign(document.createElement("li"), { textContent: x.text }))
        : [Object.assign(document.createElement("li"), { textContent: r.ok ? "No matches." : r.reason })]));
    });
    document.querySelector("#risk-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = document.querySelector("#risk-input").value;
      const r = App.page.classifyRisk(text);
      document.querySelector("#risk-out").textContent =
        `Risk: ${r.level} — ${r.why}. ${r.requiresConfirmation ? "Confirmation required." : "No confirmation needed."} ${r.allowedHere ? "" : "Not allowed on this site."}`;
    });
    document.querySelector("#export-btn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(App.page.exportData().data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "gravion-web-export.json";
      a.click();
      URL.revokeObjectURL(a.href);
    });
    const gh = document.querySelector("#github-live");
    if (gh) {
      fetch("https://api.github.com/users/gravion-ux/repos?per_page=100&sort=updated")
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then((repos) => {
          const sum = summarizeRepos(repos);
          gh.replaceChildren();
          const head = document.createElement("p");
          head.textContent = `Live from GitHub right now: ${sum.authored} authored public repos in the latest 100 · ${sum.stars} stars on them. Latest work:`;
          gh.append(head);
          const ul = document.createElement("ul"); ul.id = "search-out";
          for (const r of sum.latest) {
            const li = document.createElement("li");
            const a = document.createElement("a"); a.href = r.url; a.textContent = r.name;
            li.append(a, document.createTextNode(` — ${r.language || "code"} · ★ ${r.stars} · updated ${r.updated}`));
            ul.append(li);
          }
          gh.append(ul);
        })
        .catch(() => { gh.textContent = "Live GitHub data could not load right now — the profile link below still works."; });
    }
    document.querySelector("#import-file")?.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const result = App.page.importData(JSON.parse(await file.text()));
        document.querySelector("#note-status").textContent = result.ok
          ? `Imported ${result.importedNotes} notes, ${result.importedPlans} plans.` : result.reason;
      } catch { document.querySelector("#note-status").textContent = "Import failed: invalid JSON."; }
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
}
