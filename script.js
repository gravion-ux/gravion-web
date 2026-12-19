// Gravion Web page logic. The manual UI and the agent actions call the
// same methods, so both follow one set of rules. Notes stay in the
// visitor's browser (localStorage); nothing is sent to a server.
const STORAGE_KEY = "gravion-web-notes-v1";

export class GravionPage {
  static CAPABILITIES = [
    { id: "plan", name: "Plan a goal", detail: "Break a goal into ordered steps with a safety check on each step." },
    { id: "remember", name: "Remember notes", detail: "Save notes in this browser only; read them back any time." },
    { id: "explain", name: "Explain this site", detail: "Describe the agent network, its agents and what each may do." },
    { id: "forget", name: "Forget everything", detail: "Delete all saved notes. Always asks the visitor first." },
  ];

  constructor(storage) {
    this.storage = storage || null;
    this.notes = this.load();
    this.version = 0;
  }

  load() {
    try {
      const raw = this.storage ? this.storage.getItem(STORAGE_KEY) : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "string") : [];
    } catch { return []; }
  }

  persist() {
    try { if (this.storage) this.storage.setItem(STORAGE_KEY, JSON.stringify(this.notes)); } catch {}
  }

  getState() {
    return {
      site: "Gravion Web",
      author: "Priyanshu Kumar Thakur",
      capabilities: GravionPage.CAPABILITIES,
      agents: ["gravion_assistant", "planner", "memory_keeper", "safety_gate"],
      notes: [...this.notes],
      noteCount: this.notes.length,
      version: this.version,
      cannotDo: ["send email", "make payments", "book or buy anything", "read other visitors' data"],
    };
  }

  makePlan(goal) {
    const text = String(goal || "").trim();
    if (!text) return { ok: false, reason: "A goal is needed to make a plan.", field: "goal" };
    if (text.length > 300) return { ok: false, reason: "Keep the goal under 300 characters.", field: "goal" };
    return {
      ok: true,
      goal: text,
      steps: [
        { step: 1, action: `Define done: what finished looks like for "${text}".`, safety: "read-only" },
        { step: 2, action: "List what you already have: time, tools, budget, people.", safety: "read-only" },
        { step: 3, action: "Do the smallest first piece today and note the result.", safety: "visitor acts" },
        { step: 4, action: "Review the result, fix the biggest blocker, repeat.", safety: "visitor acts" },
        { step: 5, action: "Save what worked as a note so the next plan starts smarter.", safety: "asks before deleting anything" },
      ],
    };
  }

  saveNote(text) {
    const note = String(text || "").trim();
    if (!note) return { ok: false, reason: "The note is empty.", field: "text" };
    if (note.length > 500) return { ok: false, reason: "Keep notes under 500 characters.", field: "text" };
    if (this.notes.length >= 50) return { ok: false, reason: "Note limit reached (50). Forget old notes first." };
    this.notes.push(note);
    this.version += 1;
    this.persist();
    this.render();
    return { ok: true, saved: note, noteCount: this.notes.length, version: this.version };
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
    this.persist();
    this.render();
    return { ok: true, removed, noteCount: 0, version: this.version };
  }

  render() {
    if (typeof document === "undefined") return;
    const list = document.querySelector("#notes-list");
    if (!list) return;
    list.replaceChildren(...this.notes.map((note) => {
      const li = document.createElement("li");
      li.textContent = note;
      return li;
    }));
    const empty = document.querySelector("#notes-empty");
    if (empty) empty.hidden = this.notes.length > 0;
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
      const plan = App.page.makePlan(goal);
      const out = document.querySelector("#plan-out");
      out.replaceChildren(...(plan.ok
        ? plan.steps.map((s) => { const li = document.createElement("li"); li.textContent = `${s.action} (${s.safety})`; return li; })
        : [Object.assign(document.createElement("li"), { textContent: plan.reason })]));
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
}
