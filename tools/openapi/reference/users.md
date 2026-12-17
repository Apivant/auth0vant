# users

43 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path | SDK call | Scopes | Summary | Notes |
|---|---|---|---|---|---|
| POST | `/users/{id}/authentication-methods` | `users.authenticationMethods.create` | create:authentication_methods | Creates an authentication method for a given user |  |
| DELETE | `/users/{id}/authentication-methods/{authentication_method_id}` | `users.authenticationMethods.delete` | delete:authentication_methods | Delete an authentication method by ID |  |
| DELETE | `/users/{id}/authentication-methods` | `users.authenticationMethods.deleteAll` | delete:authentication_methods | Delete all authentication methods for the given user |  |
| GET | `/users/{id}/authentication-methods/{authentication_method_id}` | `users.authenticationMethods.get` | read:authentication_methods | Get an authentication method by ID |  |
| GET | `/users/{id}/authentication-methods` | `users.authenticationMethods.list` | read:authentication_methods | Get a list of authentication methods |  |
| PUT | `/users/{id}/authentication-methods` | `users.authenticationMethods.set` | update:authentication_methods | Update all authentication methods by replacing them with the given ones |  |
| PATCH | `/users/{id}/authentication-methods/{authentication_method_id}` | `users.authenticationMethods.update` | update:authentication_methods | Update an authentication method |  |
| DELETE | `/users/{id}/authenticators` | `users.authenticators.deleteAll` | delete:guardian_enrollments | Delete All Authenticators |  |
| GET | `/users/{id}/connected-accounts` | `users.connectedAccounts.list` | read:users | Get a User's Connected Accounts |  |
| POST | `/users` | `users.create` | create:users | Create a User |  |
| DELETE | `/users/{id}` | `users.delete` | delete:users, delete:current_user | Delete a User |  |
| DELETE | `/users/{id}/consent-signing-keys/{kid}` | `users.deleteConsentSigningKey` | update:users | Delete a consent signing key by key ID |  |
| GET | `/users/{id}/effective-permissions` | `users.effectivePermissions.list` | read:user_effective_permissions | List the permissions assigned to a user directly or through roles or groups. |  |
| GET | `/users/{id}/effective-permissions/sources/effective-roles` | `users.effectivePermissions.sources.roles.list` | read:user_permission_source_roles | List the roles which grant the user a given permission (whether directly or through groups). |  |
| GET | `/users/{id}/effective-roles` | `users.effectiveRoles.list` | read:user_effective_roles | List the roles for a user with sources: directly assigned or through group membership. |  |
| GET | `/users/{id}/effective-roles/sources/groups` | `users.effectiveRoles.sources.groups.list` | read:user_role_source_groups | Get a user's role source groups |  |
| GET | `/users/{id}/enrollments` | `users.enrollments.get` | read:users, read:current_user | Get the First Confirmed Multi-factor Authentication (MFA) Enrollment |  |
| GET | `/users/{id}` | `users.get` | read:users, read:current_user, read:user_idp_tokens | Get a User |  |
| GET | `/users/{id}/consent-signing-keys/{kid}` | `users.getConsentSigningKey` | read:users | Get a consent signing key by key ID |  |
| GET | `/users/{id}/groups` | `users.groups.get` | read:groups | Get user's groups |  |
| DELETE | `/users/{id}/identities/{provider}/{user_id}` | `users.identities.delete` | update:users, update:current_user_identities | Unlink a User Identity |  |
| POST | `/users/{id}/identities` | `users.identities.link` | update:users, update:current_user_identities | Link a User Account |  |
| GET | `/users` | `users.list` | read:users, read:user_idp_tokens | List or Search Users |  |
| GET | `/users/{id}/consent-signing-keys` | `users.listConsentSigningKeys` | read:users | Get consent signing keys for a user |  |
| GET | `/users-by-email` | `users.listUsersByEmail` | read:users | Search Users by Email |  |
| GET | `/users/{id}/logs` | `users.logs.list` | read:logs, read:logs_users | Get user's log events |  |
| DELETE | `/users/{id}/multifactor/{provider}` | `users.multifactor.deleteProvider` | update:users | Delete a User's Multi-factor Provider |  |
| POST | `/users/{id}/multifactor/actions/invalidate-remember-browser` | `users.multifactor.invalidateRememberBrowser` | update:users | Invalidate All Remembered Browsers for Multi-factor Authentication (MFA) |  |
| GET | `/users/{id}/organizations` | `users.organizations.list` | read:organizations | List user's organizations |  |
| POST | `/users/{id}/permissions` | `users.permissions.create` | update:users | Assign Permissions to a User |  |
| DELETE | `/users/{id}/permissions` | `users.permissions.delete` | update:users | Remove Permissions from a User |  |
| GET | `/users/{id}/permissions` | `users.permissions.list` | read:users | Get a User's Permissions |  |
| DELETE | `/users/{user_id}/refresh-tokens` | `users.refreshToken.delete` | delete:refresh_tokens | Delete refresh tokens for a user |  |
| GET | `/users/{user_id}/refresh-tokens` | `users.refreshToken.list` | read:refresh_tokens | Get refresh tokens for a user |  |
| POST | `/users/{id}/recovery-code-regeneration` | `users.regenerateRecoveryCode` | update:users | Generate New Multi-factor Authentication (MFA) Recovery Code |  |
| POST | `/users/{id}/revoke-access` | `users.revokeAccess` | delete:sessions, delete:refresh_tokens | Revokes selected resources from a user |  |
| POST | `/users/{id}/risk-assessments/clear` | `users.riskAssessments.clear` | update:users | Clear risk assessment assessors for a specific user |  |
| POST | `/users/{id}/roles` | `users.roles.assign` | update:users, create:role_members | Assign roles to a user |  |
| DELETE | `/users/{id}/roles` | `users.roles.delete` | update:users, delete:role_members | Remove roles from a user |  |
| GET | `/users/{id}/roles` | `users.roles.list` | read:users, read:roles, read:role_members | Get a user's roles |  |
| DELETE | `/users/{user_id}/sessions` | `users.sessions.delete` | delete:sessions | Delete sessions for user |  |
| GET | `/users/{user_id}/sessions` | `users.sessions.list` | read:sessions | Get sessions for user |  |
| PATCH | `/users/{id}` | `users.update` | update:users, update:users_app_metadata, update:current_user_metadata | Update a User |  |

## Enums

- `IncludeUserProfileSizeHeaderEnum` (`Auth0-Include-User-Profile-Size` parameter): `true`
- `SearchEngineVersionsEnum` (`search_engine` parameter): `v1`, `v2`, `v3`
- `UserIdentityProviderEnum` (`provider` parameter): `ad`, `adfs`, `amazon`, `apple`, `dropbox`, `bitbucket`, `auth0-oidc`, `auth0`, `baidu`, `bitly`, `box`, `custom`, `daccount`, `dwolla`, `email`, `evernote-sandbox`, `evernote`, `exact`, `facebook`, `fitbit`, `github`, `google-apps`, `google-oauth2`, `instagram`, `ip`, `line`, `linkedin`, `oauth1`, `oauth2`, `office365`, `oidc`, `okta`, `paypal`, `paypal-sandbox`, `pingfederate`, `planningcenter`, `salesforce-community`, `salesforce-sandbox`, `salesforce`, `samlp`, `sharepoint`, `shopify`, `shop`, `sms`, `soundcloud`, `thirtysevensignals`, `twitter`, `untappd`, `vkontakte`, `waad`, `weibo`, `windowslive`, `wordpress`, `yahoo`, `yandex`
- `UserMultifactorProviderEnum` (`provider` parameter): `duo`, `google-authenticator`
