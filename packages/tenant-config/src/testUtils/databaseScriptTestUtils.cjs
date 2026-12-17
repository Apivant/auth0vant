// Shared helpers for a scaffolded project's database connection script smoke tests. Plain
// CommonJS (not TypeScript) since a scaffolded project's
// tenants/<tenant>/database-connections/**/*.test.js files run under Jest, not tsx - required
// directly from the installed package, e.g.
// require("auth0vant/packages/tenant-config/src/testUtils/databaseScriptTestUtils.cjs").
//
// A custom database script has no `module.exports` - each file is a single bare
// `function <name>(...)` that Auth0's legacy sandbox calls directly by position, with
// `configuration` and a set of error constructors injected as globals (see scriptEslint.ts's
// DATABASE_SCRIPT_GLOBALS). A plain `require()` can't reach that function, so this loads the
// file's source into a `vm` context shaped like that sandbox and hands back the function - a
// top-level function declaration run in a vm context attaches to the context object, the same
// way it would to a global object.

const fs = require("fs");
const vm = require("vm");

class WrongUsernameOrPasswordError extends Error {}
class ValidationError extends Error {}
class UnauthorizedError extends Error {}
class InvalidSignupError extends Error {}
class PasswordStrengthError extends Error {}
class PasswordHistoryError extends Error {}
class PasswordDictionaryError extends Error {}
class PasswordNoUserInfoError extends Error {}

const ERROR_CONSTRUCTORS = {
  WrongUsernameOrPasswordError,
  ValidationError,
  UnauthorizedError,
  InvalidSignupError,
  PasswordStrengthError,
  PasswordHistoryError,
  PasswordDictionaryError,
  PasswordNoUserInfoError,
};

// A stand-in for the `request` package's `(options, callback)` shape. Pass one response
// (reused for every call) or an array consumed in order for scripts that chain calls -
// the last entry repeats for any call past the end of the array.
//
// The callback fires on the next tick, not synchronously: the real `request` library is
// always async, and a script may rely on that - e.g. a `const` declared further down its own
// function body, after the call that triggers this callback, only read from inside the
// callback. A synchronous mock would hit it mid-TDZ.
function createMockRequest(responses) {
  const list = Array.isArray(responses) ? responses : [responses];
  let callIndex = 0;
  return jest.fn((_options, callback) => {
    const next = list[Math.min(callIndex, list.length - 1)];
    callIndex += 1;
    process.nextTick(() => {
      if (next.error) return callback(next.error);
      callback(null, { statusCode: next.statusCode ?? 200 }, next.body);
    });
  });
}

// Loads one tenants/<tenant>/database-connections/<name>/<script>.js file into a vm context
// shaped like Auth0's legacy sandbox, and returns its single entry-point function.
function loadScript(filePath, functionName, { configuration = {}, mockRequest } = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const context = vm.createContext({
    configuration,
    console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    require: (name) => {
      if (name === "request")
        return mockRequest || createMockRequest({ statusCode: 200, body: {} });
      throw new Error(
        `database script test sandbox: no mock registered for require('${name}')`
      );
    },
    ...ERROR_CONSTRUCTORS,
  });
  new vm.Script(source, { filename: filePath }).runInContext(context);
  return context[functionName];
}

// Promisifies a database script's callback(err, result) so tests can `await` it.
function runScript(fn, ...args) {
  return new Promise((resolve, reject) => {
    fn(...args, (err, result) => (err ? reject(err) : resolve(result)));
  });
}

module.exports = { loadScript, runScript, createMockRequest };
