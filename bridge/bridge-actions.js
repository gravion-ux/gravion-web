// Reads shared with other agent sites. get_site_state here returns only
// what the public page shows (capabilities and agents); a visitor's notes
// never leave their own page, so the bridge returns an empty note list.
import { GravionPage } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_site_state",
      description: "Read Gravion Web's public capabilities, its agents and what it cannot do. Changes nothing. Call it before answering about what this site offers.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => new GravionPage(null).getState(),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
