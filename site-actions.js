// Registers Gravion Web's operations with the agent runtime.
// Only names in agent-manifest.json actions.agentTools become model tools.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.makePlanAction());
    actions.register(SiteActions.saveNoteAction());
    actions.register(SiteActions.clearNotesAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read this site's capabilities, its agents, what it cannot do, the visitor's saved notes and the current version. Call it before answering about capabilities or notes, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static makePlanAction() {
    return {
      name: "make_plan",
      description: "Make an ordered step plan for a goal the visitor stated. Changes nothing. Returns the steps, or ok false with a reason.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["goal"],
        properties: { goal: { type: "string", minLength: 1, maxLength: 300, description: "The visitor's goal in their own words." } },
      },
      execute: (args) => App.page.makePlan(args.goal),
    };
  }

  static saveNoteAction() {
    return {
      name: "save_note",
      description: "Save one note in the visitor's browser when they ask to remember something. Returns the saved note and new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["text"],
        properties: { text: { type: "string", minLength: 1, maxLength: 500, description: "The note to remember." } },
      },
      execute: (args) => App.page.saveNote(args.text),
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
