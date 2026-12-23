# demo generate

Builds new local tenant config files from a templates directory - useful for templating config for
a new client rather than pulling it from an existing tenant. No Management API client involved
unless you choose to import what it creates (see below).

## Usage

```bash
demo generate [options]
```

| Flag              | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--tenant <name>` | Tenant directory name (skips interactive selection).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `--dir <path>`    | Directory to read templates from. Templates live in a separate, privately-cloned repo (`auth0-templates`); without this flag, that repo is assumed to be checked out as a sibling of the current project directory. Not required for `Prompts - Partials`/`Universal Login Template`/`Custom Domains (Auth0-managed)`/`Error Page`/`Email Templates`/`Email Provider`/`Phone Templates`/`Phone Provider`/`Vault Connections`, which work with no templates directory at all, and only optional for `APIs`/`Client Grants`/`Action Modules`/`Actions`/`Event Streams (Action)`, which offer a template-free "Blank" option alongside any real templates found. |
| `--blank`         | For `APIs`/`Client Grants`/`Action Modules`/`Actions`/`Event Streams (Action)`, skip the template-vs-blank picker entirely and go straight to the blank, no-template path. No effect on any other type.                                                                                                                                                                                                                                                                                                                                                                                                            |
| `--import`        | Skip the "import this now?" prompt below and import everything this run created automatically - for scripted/non-interactive use. Declines any secret-placeholder-scaffold prompt automatically too, since there's no way to supply an env var name non-interactively.                                                                                                                                                                                                                                                                                                                         |
| `--skip-import`   | The opposite of `--import` - never offers to import what this run creates. Pass either this or `--import`, not both.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Prompts for an entity type, then a template of that type, then whatever that template needs.

## Entity types you can generate

`APIs`, `Client Grants`, `Action Modules`, `Actions`, `Event Streams (Action)`, `Applications`,
`Flows`, `Forms`, `Log Stream`, `Solution`, `Token Exchange`, `Prompts - Partials`,
`Prompts - Text`, `Universal Login Template`, `Custom Domains (Auth0-managed)`, `Error Page`,
`Email Templates`, `Email Provider`, `Phone Templates`, `Phone Provider`, and `Vault Connections`.

`Prompts - Partials`, `Prompts - Text`, `Universal Login Template`,
`Custom Domains (Auth0-managed)`, `Error Page`, `Email Templates`, `Email Provider`,
`Phone Templates`, `Phone Provider`, and `Vault Connections` have built-in defaults and work
without any templates directory at all.

`APIs`, `Client Grants`, `Action Modules`, `Actions`, and `Event Streams (Action)` each offer a
"Blank" choice alongside any real templates found for that type (or skip straight to blank when
none exist):

- **API blank** - prompts for name and identifier, no default.
- **Client Grants blank** - prompts for the target API (a local file by name, or a free-text
  audience) and which local client the grant applies to.
- **Action Modules blank** - writes just a name and an empty `code.js` stub.
- **Actions** - always asks for the trigger first, then lists the Actions available for that
  trigger (including a "Blank" choice). Choosing blank asks for the name next (suggesting a
  default name built from the trigger, e.g. `[Post Login] [00] Testing`), and writes a no-op
  `code.js` stub with the trigger's real handler function name.
- **Event Streams (Action) blank** - prompts for a name, one or more event types, which local
  Action to send events to (or scaffolds and imports a new blank one on the spot), and whether to
  enable the stream immediately. Only ever builds an `action` destination, whether blank or
  templated - `webhook`/`eventbridge` are still fully pullable/pushable, just not something this
  flow builds interactively. A real `Event Stream > <name>` template (its own `event.json`) is
  taken close to verbatim - only its `destination.configuration.action_id` (a suggested Action
  name, never a real id) ever gets resolved: a local Action already imported under that exact name
  is used with no prompt at all; otherwise it falls back to the same "which Action" picker the
  blank path uses, defaulting a freshly-generated Action's own name to the suggestion instead of
  the generic `[Event Stream] <name>` shape.

`Applications` is deliberately excluded from the blank path - a blank client needs app-type-specific
fields too complex to scaffold generically.

`Vault Connections` prompts for a name, then which third-party service (`app_id`) the connection is
for. Choosing `AUTH0` also prompts to pick one of this tenant's own locally-present clients, an API
audience (defaulting to this tenant's own Management API), and an env var name for that client's
secret (scaffolded as a `##NAME##` placeholder, same as any other secret field here). Every other
service is written with no setup at all - finish configuring those through Auth0's own dashboard,
which walks you through that service's real OAuth/API-key flow.

`Flows` is template-only - no blank path, since a flow's actions are too template-specific to
scaffold generically. Prompts for a name (defaulting to the template's own). If the template
references a vault connection at all - any `connection_id` found anywhere in its `flow.json`,
whatever value it currently holds (a hand-authored template can use `null` to mark "fill this in";
a template that's just a flow exported straight from another tenant instead has that tenant's own
real connection id, which is just as invalid to reuse here) - prompts once to pick which
locally-present `Vault Connections` record the flow should use, then substitutes that connection's
real id everywhere any `connection_id` was found. A template needing a connection with none
generated locally yet fails clearly, telling you to generate or pull one first.

`Forms` is template-only too, same reasoning as `Flows`. Prompts for a name (defaulting to the
template's own). A form commonly references _several different_ flows at once (e.g. "Form >
Change Email with Verification" references four, by node), so unlike `Flows`' own single-answer
`connection_id` resolution, each distinct `flow_id` value found in the template's `form.json` gets
its own prompt against this tenant's local `Flows` records - same "whatever the value currently is"
rule (`null`, a flow's name, or a real foreign-tenant id are all treated identically). A template
needing a flow with none generated locally yet fails clearly, telling you to generate or pull one
first.

## Importing what you just generated

After writing a file, `generate` reports exactly what it created and, for each record whose entity
supports import, prompts `Import "<entity>/<file>" now?`. Declining leaves the file as a normal new
local record, pushable later via `push --import`. Confirming authenticates and imports it
immediately. Only ever offers to import what this run just created - never sweeps in other,
unrelated new local files.

Importing an `actions` file this way always deploys it, then - for each of its `supported_triggers`
it isn't already bound to - asks whether to bind it to that trigger now (writing the refreshed
bindings into `tenants/<tenant>/triggers/<id>.json` too). `--import` answers both of these prompts
automatically (always deploy, which already happens unconditionally, and always bind), so
generating a new Action with `--import` is enough to have it running end to end in one command. See
`push`'s own "Importing an Action" section for more detail - this is the same behavior, triggered
from the other direction.

## Solutions

A `Solution > ...` template can include a `solution.json` file listing the other top-level
templates (by their full `Type > Name`) it's built from - only `Action`, `Flow`, and `Form`
templates are supported inside a solution. Every referenced template is checked for existence
before anything is written; if any are missing, nothing is created.

`solution.json` can be an array of template names, using each template's default output name:

```json
["Action > Post-Login > Add Custom Claims", "Flow > Send Welcome Email"]
```

Or an object keyed by template name, where a value can override the output name and/or mark the
entry as optional:

```json
{
  "Action > Post-Login > Add Custom Claims": { "name": "Custom Claims - Onboarding" },
  "Flow > Send Welcome Email": { "optional": true },
  "Form > Progressive Profiling": null
}
```

Setting `"optional": true` prompts to confirm whether to create that entry before it's written;
declining skips it without affecting the rest of the solution. If a `Solution` template has no
`solution.json`, its own subdirectories (named `Action > ...`, `Flow > ...`, `Form > ...`) are used
instead.
