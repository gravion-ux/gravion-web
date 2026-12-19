import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GravionPage } from "../script.js";
import { registerActions } from "../site-actions.js";
import { AssistantMount } from "../site.js";

const root = new URL("../", import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, root), "utf8"));

test("manifest, network and discovery files agree", () => {
  const manifest = readJson("agent-manifest.json");
  const network = readJson("gravion_web.network.json");
  assert.equal(manifest.networks[0].name, "gravion_web");
  assert.equal(manifest.networks[0].front_man, "gravion_assistant");
  const names = JSON.stringify(network);
  for (const agent of ["gravion_assistant", "planner", "memory_keeper", "safety_gate"]) {
    assert.ok(names.includes(agent), agent);
  }
  assert.deepEqual(manifest.actions.agentTools, ["get_site_state", "make_plan", "save_note", "clear_notes"]);
  assert.ok(readJson(".well-known/nsdeploy.json"));
  assert.ok(readJson("agent-mcp.json"));
  assert.ok(readJson("bridge/agent-manifest.json"));
});

test("actions register with the right effects", () => {
  const defs = [];
  registerActions({ register: (d) => defs.push(d) });
  assert.deepEqual(defs.map((d) => [d.name, d.effect]), [
    ["get_site_state", "read"],
    ["make_plan", "read"],
    ["save_note", "write"],
    ["clear_notes", "irreversible"],
  ]);
});

test("plan, remember, forget with version guard", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const page = new GravionPage(storage);
  assert.equal(page.makePlan("").ok, false);
  assert.equal(page.makePlan("Learn Python").steps.length, 5);
  assert.equal(page.saveNote("exam Friday").ok, true);
  assert.equal(page.getState().noteCount, 1);
  assert.equal(page.clearNotes({ expectedVersion: 99 }).ok, false);
  assert.equal(page.getState().noteCount, 1);
  const cleared = page.clearNotes({ expectedVersion: page.getState().version });
  assert.equal(cleared.removed, 1);
  assert.equal(new GravionPage(storage).getState().noteCount, 0);
});

test("delete dialog refuses stale version, shows count otherwise", () => {
  const refusal = AssistantMount.dialogContent({ action: "clear_notes", origin: "https://x.example", effect: "irreversible", arguments: { expectedVersion: 999 } });
  assert.ok(refusal.refusal);
  assert.equal(AssistantMount.DIALOGS.clear_notes.confirm, "Delete all notes");
});
