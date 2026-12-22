// Field Lab server half: the harness is GUI-only; the server module exists so
// the plugin discovers with both exports, like the product plugins. No tools,
// no hooks, no state.
import { Plugin } from "@opencode/plugin";

export default Plugin.define({
  id: "fieldlab",
  async setup() {
    // Intentionally empty: the harness lives in the window half only.
  },
});