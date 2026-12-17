import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface ActionJson {
  name: string;
  deployed: boolean;
  supported_triggers: Array<{ id: string }>;
}

interface TriggerBinding {
  action_name: string;
  display_name: string;
}

const EXCLUDED_TRIGGER_IDS = ["event-stream", "custom-token-exchange"];

// Scans tenant/actions/ for *.json files, groups deployed ones by trigger ID, and reconciles the
// result with whatever triggers/triggers.json already has - this tool only manages bindings for
// actions it tracks locally, so a binding whose action_name isn't one of those local actions
// (bound directly in the dashboard, say, or an installed integration) is left exactly as it was
// rather than being wiped out just because this rebuild doesn't know about it. A binding IS
// dropped when its action_name matches a local action that's explicitly deployed: false - that
// action is one this tool manages, and its local config says it shouldn't be bound. Sorts
// alphabetically and returns true if the file was written (content changed or did not exist).
export function buildTriggers(tenantDir: string): boolean {
  const actionsDir = join(tenantDir, "actions");

  if (!existsSync(actionsDir)) {
    return false;
  }

  const localActions = readdirSync(actionsDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(actionsDir, f), "utf-8")) as ActionJson);
  const localActionsByName = new Map(localActions.map((action) => [action.name, action]));

  const triggersJsonPath = join(tenantDir, "triggers", "triggers.json");
  let existingRaw = "";
  try {
    existingRaw = readFileSync(triggersJsonPath, "utf-8");
  } catch {
    // file doesn't exist yet - nothing to reconcile against
  }
  const existing = existingRaw
    ? (JSON.parse(existingRaw) as Record<string, TriggerBinding[]>)
    : {};

  const byTrigger = new Map<string, Map<string, TriggerBinding>>();
  function bindingsFor(triggerId: string): Map<string, TriggerBinding> {
    if (!byTrigger.has(triggerId)) byTrigger.set(triggerId, new Map());
    return byTrigger.get(triggerId)!;
  }

  for (const [triggerId, bindings] of Object.entries(existing)) {
    for (const binding of bindings) {
      const localAction = localActionsByName.get(binding.action_name);
      if (localAction && localAction.deployed === false) {
        continue;
      }
      if (!localAction) {
        console.log(
          `[buildTriggers] Keeping "${binding.action_name}" on "${triggerId}" - not tracked locally, leaving its existing binding as-is.`
        );
      }
      bindingsFor(triggerId).set(binding.action_name, binding);
    }
  }

  for (const action of localActions) {
    if (action.deployed === false) continue;

    for (const trigger of action.supported_triggers ?? []) {
      if (EXCLUDED_TRIGGER_IDS.includes(trigger.id)) continue;

      bindingsFor(trigger.id).set(action.name, {
        action_name: action.name,
        display_name: action.name,
      });
    }
  }

  const result: Record<string, TriggerBinding[]> = {};
  for (const [triggerId, bindings] of [...byTrigger.entries()].sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    result[triggerId] = [...bindings.values()].sort((a, b) =>
      a.action_name.localeCompare(b.action_name)
    );
  }

  const triggersDir = join(tenantDir, "triggers");
  if (!existsSync(triggersDir)) {
    mkdirSync(triggersDir);
  }

  const newContent = JSON.stringify(result, null, 2) + "\n";

  if (existingRaw === newContent) {
    return false;
  }

  writeFileSync(triggersJsonPath, newContent);
  return true;
}
