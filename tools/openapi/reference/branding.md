# branding

23 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                   | SDK call                                  | Scopes                 | Summary                                                    | Notes |
| ------ | -------------------------------------- | ----------------------------------------- | ---------------------- | ---------------------------------------------------------- | ----- |
| GET    | `/branding`                            | `branding.get`                            | read:branding          | Get branding settings                                      |       |
| POST   | `/branding/phone/providers`            | `branding.phone.providers.create`         | create:phone_providers | Configure the phone provider                               |       |
| DELETE | `/branding/phone/providers/{id}`       | `branding.phone.providers.delete`         | delete:phone_providers | Deletes a Phone Provider                                   |       |
| GET    | `/branding/phone/providers/{id}`       | `branding.phone.providers.get`            | read:phone_providers   | Get a phone provider                                       |       |
| GET    | `/branding/phone/providers`            | `branding.phone.providers.list`           | read:phone_providers   | Get a list of phone providers                              |       |
| POST   | `/branding/phone/providers/{id}/try`   | `branding.phone.providers.test`           | create:phone_providers | Send a test phone notification for the configured provider |       |
| PATCH  | `/branding/phone/providers/{id}`       | `branding.phone.providers.update`         | update:phone_providers | Update the phone provider                                  |       |
| POST   | `/branding/phone/templates`            | `branding.phone.templates.create`         | create:phone_templates | Create a phone notification template                       |       |
| DELETE | `/branding/phone/templates/{id}`       | `branding.phone.templates.delete`         | delete:phone_templates | Delete a phone notification template                       |       |
| GET    | `/branding/phone/templates/{id}`       | `branding.phone.templates.get`            | read:phone_templates   | Get a phone notification template                          |       |
| GET    | `/branding/phone/templates`            | `branding.phone.templates.list`           | read:phone_templates   | Get a list of phone notification templates                 |       |
| PATCH  | `/branding/phone/templates/{id}/reset` | `branding.phone.templates.reset`          | update:phone_templates | Resets a phone notification template values                |       |
| POST   | `/branding/phone/templates/{id}/try`   | `branding.phone.templates.test`           | create:phone_templates | Send a test phone notification for the configured template |       |
| PATCH  | `/branding/phone/templates/{id}`       | `branding.phone.templates.update`         | update:phone_templates | Update a phone notification template                       |       |
| DELETE | `/branding/templates/universal-login`  | `branding.templates.deleteUniversalLogin` | delete:branding        | Delete template for New Universal Login Experience         |       |
| GET    | `/branding/templates/universal-login`  | `branding.templates.getUniversalLogin`    | read:branding          | Get template for New Universal Login Experience            |       |
| PUT    | `/branding/templates/universal-login`  | `branding.templates.updateUniversalLogin` | update:branding        | Set template for New Universal Login Experience            |       |
| POST   | `/branding/themes`                     | `branding.themes.create`                  | update:branding        | Create branding theme                                      |       |
| DELETE | `/branding/themes/{themeId}`           | `branding.themes.delete`                  | delete:branding        | Delete branding theme                                      |       |
| GET    | `/branding/themes/{themeId}`           | `branding.themes.get`                     | read:branding          | Get branding theme                                         |       |
| GET    | `/branding/themes/default`             | `branding.themes.getDefault`              | read:branding          | Get default branding theme                                 |       |
| PATCH  | `/branding/themes/{themeId}`           | `branding.themes.update`                  | update:branding        | Update branding theme                                      |       |
| PATCH  | `/branding`                            | `branding.update`                         | update:branding        | Update branding settings                                   |       |
