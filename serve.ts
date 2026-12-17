import {
  createApp,
  handleChangePasswordEmail,
  handleChangePasswordLink,
  handleVerifyEmail,
  handleLoginRedirect,
  handleLogout,
  handleCreateUser,
  handleSearchUsers,
  handleStoreIdToken,
  handleSessionTransfer,
  renderClientPage,
  renderCallbackPage,
} from "auth0vant/packages/app/src/index.js";
import { resolveBaseUrl } from "auth0vant/packages/tenant-config/src/clientUrls.js";

const {
  app,
  anyClientMiddleware,
  loginableClientMiddleware,
  createUsersClientMiddleware,
  readUsersClientMiddleware,
  localAppPort,
} = await createApp();

app.get("/client/:clientId", anyClientMiddleware, (request, response) => {
  return renderClientPage({ request, response, env: process.env });
});

app.get(
  "/change-password-email/:clientId",
  loginableClientMiddleware,
  async (request, response) => {
    return handleChangePasswordEmail({ request, response, env: process.env });
  }
);

app.get(
  "/change-password-link/:clientId",
  loginableClientMiddleware,
  async (request, response) => {
    return handleChangePasswordLink({ request, response, env: process.env });
  }
);

app.post(
  "/change-password-link/:clientId",
  loginableClientMiddleware,
  async (request, response) => {
    return handleChangePasswordLink({ request, response, env: process.env });
  }
);

app.get(
  "/verify-email/:clientId",
  loginableClientMiddleware,
  async (request, response) => {
    return handleVerifyEmail({ request, response, env: process.env });
  }
);

app.get("/login/:clientId", loginableClientMiddleware, (request, response) => {
  return handleLoginRedirect({ request, response, env: process.env });
});

app.get("/logout", (request, response) => {
  return handleLogout({ request, response });
});

app.get("/callback/:clientId", loginableClientMiddleware, async (request, response) => {
  return renderCallbackPage({ request, response, env: process.env });
});

app.post("/store-id-token", (request, response) => {
  return handleStoreIdToken({ request, response });
});

app.post(
  "/create-user/:clientId",
  anyClientMiddleware,
  createUsersClientMiddleware,
  async (request, response) => {
    return handleCreateUser({ request, response });
  }
);

app.post(
  "/search-users/:clientId",
  anyClientMiddleware,
  readUsersClientMiddleware,
  async (request, response) => {
    return handleSearchUsers({ request, response });
  }
);

const sessionTransferSubjectTokenType = process.env.SESSION_TRANSFER_SUBJECT_TOKEN_TYPE;
if (sessionTransferSubjectTokenType) {
  app.get("/session-transfer", async (request, response) => {
    return handleSessionTransfer({
      request,
      response,
      env: process.env,
      localAppPort,
      subjectTokenType: sessionTransferSubjectTokenType,
    });
  });
}

app.listen(localAppPort, () => {
  console.log(
    `Server running at ${resolveBaseUrl(process.env, localAppPort)} on port ${localAppPort}`
  );
});
