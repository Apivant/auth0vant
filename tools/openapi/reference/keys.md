# keys

18 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                  | SDK call                                  | Scopes                                                 | Summary                                         | Notes |
| ------ | ------------------------------------- | ----------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- | ----- |
| DELETE | `/keys/custom-signing`                | `keys.customSigning.delete`               | delete:custom_signing_keys                             | Delete custom signing keys                      |       |
| GET    | `/keys/custom-signing`                | `keys.customSigning.get`                  | read:custom_signing_keys                               | Get custom signing keys                         |       |
| PUT    | `/keys/custom-signing`                | `keys.customSigning.set`                  | create:custom_signing_keys, update:custom_signing_keys | Create or replace custom signing keys           |       |
| POST   | `/keys/encryption`                    | `keys.encryption.create`                  | create:encryption_keys                                 | Create the new encryption key                   |       |
| POST   | `/keys/encryption/{kid}/wrapping-key` | `keys.encryption.createPublicWrappingKey` | create:encryption_keys                                 | Create the public wrapping key                  |       |
| DELETE | `/keys/encryption/{kid}`              | `keys.encryption.delete`                  | delete:encryption_keys                                 | Delete the encryption key by its key id         |       |
| GET    | `/keys/encryption/{kid}`              | `keys.encryption.get`                     | read:encryption_keys                                   | Get the encryption key by its key id            |       |
| POST   | `/keys/encryption/{kid}`              | `keys.encryption.import`                  | update:encryption_keys                                 | Import the encryption key                       |       |
| GET    | `/keys/encryption`                    | `keys.encryption.list`                    | read:encryption_keys                                   | Get all encryption keys                         |       |
| POST   | `/keys/encryption/rekey`              | `keys.encryption.rekey`                   | create:encryption_keys, update:encryption_keys         | Rekey the key hierarchy                         |       |
| POST   | `/keys/network-acls`                  | `keys.networkAcls.create`                 | create:network_acl_keys                                | Create a Network ACL key                        |       |
| DELETE | `/keys/network-acls/{id}`             | `keys.networkAcls.delete`                 | delete:network_acl_keys                                | Delete a Network ACL key                        |       |
| GET    | `/keys/network-acls/{id}`             | `keys.networkAcls.get`                    | read:network_acl_keys                                  | Get a Network ACL Key                           |       |
| GET    | `/keys/network-acls`                  | `keys.networkAcls.list`                   | read:network_acl_keys                                  | Get all Network ACL keys                        |       |
| GET    | `/keys/signing/{kid}`                 | `keys.signing.get`                        | read:signing_keys                                      | Get an Application Signing Key by its key id    |       |
| GET    | `/keys/signing`                       | `keys.signing.list`                       | read:signing_keys                                      | Get all Application Signing Keys                |       |
| PUT    | `/keys/signing/{kid}/revoke`          | `keys.signing.revoke`                     | update:signing_keys                                    | Revoke an Application Signing Key by its key id |       |
| POST   | `/keys/signing/rotate`                | `keys.signing.rotate`                     | create:signing_keys, update:signing_keys               | Rotate the Application Signing Key              |       |
