import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GravionPage, parseDays } from "../script.js";
import { registerActions } from "../site-actions.js";
import { AssistantMount } from "../site.js";

const root = new URL("../", import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, root), "utf8"));
const TOOLS = ["get_site_state", "make_plan", "complete_step", "save_note",
  "search_notes", "daily_brief", "classify_risk", "export_data", "clear_notes"];
const memStorage = () => {
  const store = new Map();
  return { store, getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
};

test("manifest, network and discovery files agree", () => {
  const manifest = readJson("agent-manifest.json");
  const network = readJson("gravion_web.network.json");
  assert.equal(manifest.networks[0].name, "gravion_web");
  assert.equal(manifest.networks[0].front_man, "gravion_assistant");
  const names = JSON.stringify(network);
  for (const agent of ["gravion_assistant", "planner", "memory_keeper", "safety_gate"]) {
    assert.ok(names.includes(agent), agent);
  }
  assert.deepEqual(manifest.actions.agentTools, TOOLS);
  for (const tool of TOOLS) assert.ok(names.includes("website_" + tool), tool);
  assert.ok(readJson(".well-known/nsdeploy.json"));
  assert.ok(readJson("agent-mcp.json"));
  assert.ok(readJson("bridge/agent-manifest.json"));
});

test("actions register with the right effects", () => {
  const defs = [];
  registerActions({ register: (d) => defs.push(d) });
  assert.deepEqual(defs.map((d) => [d.name, d.effect]), [
    ["get_site_state", "read"], ["make_plan", "write"], ["complete_step", "write"],
    ["save_note", "write"], ["search_notes", "read"], ["daily_brief", "read"],
    ["classify_risk", "read"], ["export_data", "read"], ["clear_notes", "irreversible"],
  ]);
});

test("planner: domain, timeframe, dated steps, progress", () => {
  const page = new GravionPage(memStorage());
  assert.equal(parseDays("in 2 weeks"), 14);
  assert.equal(parseDays("in 3 months"), 90);
  const plan = page.makePlan("Learn Python in 30 days");
  assert.equal(plan.ok, true);
  assert.equal(plan.domain, "learn");
  assert.equal(plan.days, 30);
  assert.equal(plan.steps.length, 5);
  assert.ok(plan.steps[4].day <= 30 && plan.steps[0].due <= plan.steps[4].due);
  assert.equal(page.makePlan("Security audit of my plugin").domain, "security");
  const done = page.completeStep(plan.planId);
  assert.equal(done.progress, 20);
  assert.ok(done.next);
  assert.equal(page.makePlan("").ok, false);
});

test("memory: tags, search, pin, legacy migration", () => {
  const storage = memStorage();
  storage.setItem("gravion-web-notes-v1", JSON.stringify(["old plain note"]));
  const page = new GravionPage(storage);
  assert.equal(page.getState().noteCount, 1);
  const saved = page.saveNote("#exam Physics paper Friday");
  assert.deepEqual(saved.tags, ["exam"]);
  assert.equal(page.searchNotes("#exam").count, 1);
  assert.equal(page.searchNotes("physics").count, 1);
  assert.equal(page.searchNotes("chemistry").count, 0);
  assert.equal(page.togglePin(saved.id).pinned, true);
  assert.deepEqual(page.dailyBrief().pinnedNotes, ["#exam Physics paper Friday"]);
});

test("safety gate: risk classes + audit chain + version-guarded delete", () => {
  const page = new GravionPage(memStorage());
  assert.equal(page.classifyRisk("Delete all notes").level, "irreversible");
  assert.equal(page.classifyRisk("Delete all notes").requiresConfirmation, true);
  assert.equal(page.classifyRisk("Pay the invoice").allowedHere, false);
  assert.equal(page.classifyRisk("What can this site do?").level, "read");
  page.saveNote("exam Friday");
  assert.equal(page.clearNotes({ expectedVersion: 99 }).ok, false);
  assert.equal(page.getState().noteCount, 1);
  const cleared = page.clearNotes({ expectedVersion: page.getState().version });
  assert.equal(cleared.removed, 1);
  assert.equal(page.verifyAudit().ok, true);
  page.audit[0].detail = "tampered";
  assert.equal(page.verifyAudit().ok, false);
});

test("export/import round-trip with validation", () => {
  const a = new GravionPage(memStorage());
  a.saveNote("#idea contest demo");
  a.makePlan("Build an app in 2 weeks");
  const data = a.exportData().data;
  const b = new GravionPage(memStorage());
  assert.equal(b.importData({ app: "other" }).ok, false);
  const r = b.importData(data);
  assert.equal(r.importedNotes, 1);
  assert.equal(r.importedPlans, 1);
  assert.equal(b.searchNotes("#idea").count, 1);
});

test("delete dialog refuses stale version, shows count otherwise", () => {
  const refusal = AssistantMount.dialogContent({ action: "clear_notes", origin: "https://x.example", effect: "irreversible", arguments: { expectedVersion: 999 } });
  assert.ok(refusal.refusal);
  assert.equal(AssistantMount.DIALOGS.clear_notes.confirm, "Delete all notes");
});
