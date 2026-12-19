// One-click guided demo — runs the real engine, no key needed.
// Perfect for a <2 minute contest video: press play, narrate over it.
import { App } from "./script.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let running = false;

export async function runDemo() {
  if (running) return;
  running = true;
  const bar = document.querySelector("#demo-bar");
  const stepEl = document.querySelector("#demo-step");
  const textEl = document.querySelector("#demo-text");
  bar.hidden = false;
  const show = async (n, title, text, ms = 3400) => {
    stepEl.textContent = `Demo ${n}/6 — ${title}`;
    textEl.textContent = text;
    await sleep(ms);
    if (!running) throw new Error("stopped");
  };
  try {
    document.querySelector("#tools").scrollIntoView({ behavior: "smooth" });
    const plan = App.page.makePlan("Learn Python in 30 days");
    await show(1, "Planner", `Goal detected: ${plan.domain}, ${plan.days} days. Dated milestones created — first action today: ${plan.firstActionToday}`);
    const done = App.page.completeStep(plan.planId);
    await show(2, "Progress", `Step completed. Progress ${done.progress}%. Next: ${done.next}`);
    App.page.saveNote("#exam Physics paper is on Friday");
    App.page.saveNote("#idea Gravion demo for the contest");
    await show(3, "Memory keeper", "Two tagged notes saved in this browser only. Nothing sent to a server.");
    const found = App.page.searchNotes("#exam");
    await show(4, "Search", `Searched memory for #exam → ${found.count} match: “${found.results[0]?.text}”`);
    const risk = App.page.classifyRisk("Delete all my notes");
    await show(5, "Safety gate", `“Delete all my notes” classified ${risk.level} — ${risk.why}. Confirmation required: ${risk.requiresConfirmation}. It did NOT delete anything.`);
    const brief = App.page.dailyBrief();
    await show(6, "Daily brief + audit", `Due now: ${brief.dueToday.length} step(s). Audit chain valid: ${brief.auditValid}. Export your data any time — you own it.`, 4200);
    stepEl.textContent = "Demo complete ✓";
    textEl.textContent = "That was the real engine, no key, no server. Add your own key below to chat with Gravion AI.";
  } catch { /* stopped by visitor */ }
  running = false;
  setTimeout(() => { bar.hidden = true; }, 6000);
}

if (typeof document !== "undefined") {
  const wire = () => {
    document.querySelector("#demo-btn")?.addEventListener("click", runDemo);
    document.querySelector("#demo-stop")?.addEventListener("click", () => {
      running = false;
      document.querySelector("#demo-bar").hidden = true;
    });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
}
