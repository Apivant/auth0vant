# Agent Instructions

This file contains project-specific instructions for AI agents working on this repository. Please acknowledge that you've read this when we start a session.

## Project structure

Separate and shared components are in `packages/*` and may have their own `README.md` and `AGENTS.md` which should augment or supercede what's in here. Specifically:

- If the user says we're working on the app package, that means we're working in `packages/app`
- If the user says we're working on the import command, that means we're working in `packages/import` with user-facing docs in `docs/commands/import.md`
- If the user says we're working on an entity, that's in `packages/core/src/management-api`
- Any other command will be in here `packages/tenant/src/commands` with docs in `docs/commands`

## Development Workflow

Note that this app code will be used as an example and needs to be developed step-by-step. Please check in with the operator regularly with status and questions about how to implement.

### Before Each Coding Block

- Clarify instructions received if there is any ambiguity
- Check the solution against the overall project goals
- Determine whether the implementation should be split into chunks
- Check for any uncommitted code in relevant areas
- When working with Auth0 entites, check the OpenAPI reference here: `tools/openapi/reference`

### Code Style

TypeScript-specific style rules (guard clauses, single-object parameters) live in
`.claude/rules/typescript-style.md` instead of here, since they only apply when touching `.ts`/
`.tsx` files.

- Code comments should only be placed to help understand the nearby code, not document the system at large. They should also be relevant for the code currently, not refer to a previous state.
- README documents should concisely describe endpoints and usage, not add technical information about the system.
- One module at a time - complete workflow before moving on
- Bias towards more clear variable names rather than short ones
- Separate out each API call into it's own module for educational purposes
- Do not duplicate documentation across README files and code comments
- NEVER interact with version control except to check status
- Directories should be kebab-case, files should be camelCase
- Split logic into its own function/module only when there's real validation, parsing, or branching worth isolating (and maybe testing); keep a single-call-site, no-branching step inline in whatever calls it rather than giving it a name of its own
- Occasional, human-run setup commands (e.g. `init`) should rely on prompts and positional args, not flags - flags are for things that run unattended or in CI/CD
- Do not use single-line if statements

### After Each Coding Block

Follow this checklist **in order** after implementing or modifying code:

1. **Write/update Tests if needed**
   - Determine if the functionality would benefit from unit tests
   - Create or update unit tests in `*.test.ts` files, as needed
   - Cover all new functionality and edge cases

2. **Build**
   - Run `npm run build` to check TypeScript
   - Fix any compilation errors

3. **Run tests**
   - Run `npm test` to execute all tests
   - All tests must pass - fix failures before proceeding

4. **Lint code**
   - Run `npm run lint` to check TypeScript types and ESLint rules
   - Fix all linting errors before proceeding

5. **Format code**
   - Run `npm run format` to apply prettier formatting
   - Commit formatted code only

6. **Update documentation**
   - Update `README.md` if user-facing tasks have changed
   - Update your notes in an agent plan, if one was provided initially

## Documentation

- If the user-facing API of the project changes, look for documents to update and ask if they should be changed
- When writing documentation for users, keep it concise and direct.
- Never mention that things work differently than before or how things work now; simply describe what needs to be described. The exception would be any kind of migration guide, project update, or other time-related documents.
