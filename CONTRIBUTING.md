# Contributing

Thanks for helping improve Gravion Web.

## Ground rules

- Keep the site static and dependency-free: no build step, no trackers.
- Visitor data stays in the visitor's browser. Never add code that sends
  notes or keys anywhere except a provider the visitor configured.
- Destructive actions must stay behind the safety gate and an explicit
  visitor confirmation.
- Keep public claims honest: describe limits plainly in the README.

## Develop

Serve the folder with any static file server, then open it in a browser.

## Test

```bash
node --test "tests/*.test.mjs"
```

All tests must pass before a pull request is merged. Add a test when you
change planner, memory, safety-gate, or manifest behaviour.

## Pull requests

Keep changes focused, explain the user-visible effect, and note any change
to the public manifest or bridge surface.
