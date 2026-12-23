# attackProtection

12 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                             | SDK call                                            | Scopes                   | Summary                                     | Notes |
| ------ | ------------------------------------------------ | --------------------------------------------------- | ------------------------ | ------------------------------------------- | ----- |
| GET    | `/attack-protection/bot-detection`               | `attackProtection.botDetection.get`                 | read:attack_protection   | Get Bot Detection settings                  |       |
| PATCH  | `/attack-protection/bot-detection`               | `attackProtection.botDetection.update`              | update:attack_protection | Update Bot Detection settings               |       |
| GET    | `/attack-protection/breached-password-detection` | `attackProtection.breachedPasswordDetection.get`    | read:attack_protection   | Get Breached Password Detection settings    |       |
| PATCH  | `/attack-protection/breached-password-detection` | `attackProtection.breachedPasswordDetection.update` | update:attack_protection | Update Breached Password Detection settings |       |
| GET    | `/attack-protection/brute-force-protection`      | `attackProtection.bruteForceProtection.get`         | read:attack_protection   | Get Brute-force settings                    |       |
| PATCH  | `/attack-protection/brute-force-protection`      | `attackProtection.bruteForceProtection.update`      | update:attack_protection | Update Brute-force settings                 |       |
| GET    | `/attack-protection/captcha`                     | `attackProtection.captcha.get`                      | read:attack_protection   | Get the CAPTCHA configuration for a tenant  |       |
| PATCH  | `/attack-protection/captcha`                     | `attackProtection.captcha.update`                   | update:attack_protection | Partial Update for CAPTCHA Configuration    |       |
| GET    | `/attack-protection/phone-provider-protection`   | `attackProtection.phoneProviderProtection.get`      | read:attack_protection   | Get Phone Provider Protection settings      |       |
| PATCH  | `/attack-protection/phone-provider-protection`   | `attackProtection.phoneProviderProtection.patch`    | update:attack_protection | Update Phone Provider Protection settings   |       |
| GET    | `/attack-protection/suspicious-ip-throttling`    | `attackProtection.suspiciousIpThrottling.get`       | read:attack_protection   | Get Suspicious IP Throttling settings       |       |
| PATCH  | `/attack-protection/suspicious-ip-throttling`    | `attackProtection.suspiciousIpThrottling.update`    | update:attack_protection | Update Suspicious IP Throttling settings    |       |
