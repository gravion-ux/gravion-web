// Registers Gravion Web's operations with the agent runtime.
// Only names in agent-manifest.json actions.agentTools become model tools.
import { App } from "./script.js";

const str = (max, description) => ({ type: "string", minLength: 1, maxLength: max, description });

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.makePlanAction());
    actions.register(SiteActions.completeStepAction());
    actions.register(SiteActions.saveNoteAction());
    actions.register(SiteActions.searchNotesAction());
    actions.register(SiteActions.dailyBriefAction());
    actions.register(SiteActions.classifyRiskAction());
    actions.register(SiteActions.exportDataAction());
    actions.register(SiteActions.clearNotesAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read this site's capabilities, its agents, what it cannot do, the visitor's saved notes, plans with progress, audit status and the current version. Call it before answering about capabilities or notes, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static makePlanAction() {
    return {
      name: "make_plan",
      description: "Make a dated milestone plan for a goal the visitor stated (domain and timeframe are detected, e.g. 'Learn Python in 30 days'). Saves the plan in the visitor's browser so progress can be tracked. Returns steps with due dates, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["goal"],
        properties: { goal: str(300, "The visitor's goal in their own words, including timeframe if given.") },
      },
      execute: (args) => App.page.makePlan(args.goal),
    };
  }

  static completeStepAction() {
    return {
      name: "complete_step",
      description: "Mark the next unfinished step of the visitor's latest plan as done and return progress percent and the next step. Use when the visitor says they finished a step.",
      effect: "write",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.completeStep(),
    };
  }

  static saveNoteAction() {
    return {
      name: "save_note",
      description: "Save one note in the visitor's browser when they ask to remember something. #tags in the text are indexed for search. Returns the saved note and new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["text"],
        properties: { text: str(500, "The note to remember.") },
      },
      execute: (args) => App.page.saveNote(args.text),
    };
  }

  static searchNotesAction() {
    return {
      name: "search_notes",
      description: "Search the visitor's saved notes by keyword or #tag. Read-only. Returns ranked matches.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["query"],
        properties: { query: str(100, "Keyword or #tag to search for.") },
      },
      execute: (args) => App.page.searchNotes(args.query),
    };
  }

  static dailyBriefAction() {
    return {
      name: "daily_brief",
      description: "Today's brief: plan steps due now, pinned notes, plan progress and audit status. Read-only.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.dailyBrief(),
    };
  }

  static classifyRiskAction() {
    return {
      name: "classify_risk",
      description: "Safety gate: classify an action the visitor is considering (e.g. 'delete all notes', 'pay the invoice') by risk level, whether confirmation is required, and whether it is allowed on this site. Read-only, changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["text"],
        properties: { text: str(300, "The action to classify, in plain words.") },
      },
      execute: (args) => App.page.classifyRisk(args.text),
    };
  }

  static exportDataAction() {
    return {
      name: "export_data",
      description: "Export the visitor's notes and plans as JSON data they own. Read-only.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.exportData(),
    };
  }

  static clearNotesAction() {
    return {
      name: "clear_notes",
      description: "Delete all of the visitor's saved notes. First call website_get_site_state in this turn and pass its current version as expectedVersion. The browser asks the visitor to confirm before anything is deleted. Returns how many notes were removed, or ok false with a reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["expectedVersion"],
        properties: { expectedVersion: { type: "integer", minimum: 0, description: "The latest version from website_get_site_state in this turn." } },
      },
      execute: (args) => App.page.clearNotes(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
