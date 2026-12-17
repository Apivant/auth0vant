---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---

- Use guard clauses to return/break/continue early; rely on the built-in Node strict assert.
- Use a single object parameter for functions with more than one value passed in.
- Every function should have an explicit return type.
- A type assertion (`as`, `!`) should carry a short comment explaining why it's necessary.
