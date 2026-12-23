# guardian

42 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path | SDK call | Scopes | Summary | Notes |
|---|---|---|---|---|---|
| POST | `/guardian/enrollments/ticket` | `guardian.enrollments.createTicket` | create:guardian_enrollment_tickets | Create a multi-factor authentication enrollment ticket |  |
| DELETE | `/guardian/enrollments/{id}` | `guardian.enrollments.delete` | delete:guardian_enrollments | Delete a multi-factor authentication enrollment |  |
| GET | `/guardian/enrollments/{id}` | `guardian.enrollments.get` | read:guardian_enrollments | Get a multi-factor authentication enrollment |  |
| GET | `/guardian/factors/duo/settings` | `guardian.factors.duo.settings.get` | read:guardian_factors | Get DUO Configuration |  |
| PUT | `/guardian/factors/duo/settings` | `guardian.factors.duo.settings.set` | update:guardian_factors | Set the DUO Configuration |  |
| PATCH | `/guardian/factors/duo/settings` | `guardian.factors.duo.settings.update` | update:guardian_factors | Update the DUO Configuration |  |
| GET | `/guardian/factors/email/settings` | `guardian.factors.email.get` | read:guardian_factors | Get Email Factor Settings |  |
| PUT | `/guardian/factors/email/settings` | `guardian.factors.email.set` | update:guardian_factors | Set the Email Factor Settings |  |
| GET | `/guardian/factors` | `guardian.factors.list` | read:guardian_factors | Get Factors and multi-factor authentication details |  |
| GET | `/guardian/factors/phone/settings` | `guardian.factors.phone.get` | read:guardian_factors | Get Phone Factor Settings |  |
| GET | `/guardian/factors/phone/message-types` | `guardian.factors.phone.getMessageTypes` | read:guardian_factors | Get Enabled Phone Factors |  |
| GET | `/guardian/factors/phone/selected-provider` | `guardian.factors.phone.getSelectedProvider` | read:guardian_factors | Get phone provider configuration |  |
| GET | `/guardian/factors/phone/templates` | `guardian.factors.phone.getTemplates` | read:guardian_factors | Get Enrollment and Verification Phone Templates |  |
| GET | `/guardian/factors/phone/providers/twilio` | `guardian.factors.phone.getTwilioProvider` | read:guardian_factors | Get Twilio configuration |  |
| PUT | `/guardian/factors/phone/settings` | `guardian.factors.phone.set` | update:guardian_factors | Set the Phone Factor Settings |  |
| PUT | `/guardian/factors/phone/message-types` | `guardian.factors.phone.setMessageTypes` | update:guardian_factors | Update the Enabled Phone Factors |  |
| PUT | `/guardian/factors/phone/selected-provider` | `guardian.factors.phone.setProvider` | update:guardian_factors | Update phone provider configuration |  |
| PUT | `/guardian/factors/phone/templates` | `guardian.factors.phone.setTemplates` | update:guardian_factors | Update Enrollment and Verification Phone Templates |  |
| PUT | `/guardian/factors/phone/providers/twilio` | `guardian.factors.phone.setTwilioProvider` | update:guardian_factors | Update Twilio configuration |  |
| GET | `/guardian/factors/push-notification/providers/apns` | `guardian.factors.pushNotification.getApnsProvider` | read:guardian_factors | Get APNS push notification configuration |  |
| GET | `/guardian/factors/push-notification/selected-provider` | `guardian.factors.pushNotification.getSelectedProvider` | read:guardian_factors | Get push notification provider |  |
| GET | `/guardian/factors/push-notification/providers/sns` | `guardian.factors.pushNotification.getSnsProvider` | read:guardian_factors | Get AWS SNS configuration |  |
| PUT | `/guardian/factors/push-notification/providers/apns` | `guardian.factors.pushNotification.setApnsProvider` | update:guardian_factors | Update APNS configuration |  |
| PUT | `/guardian/factors/push-notification/providers/fcm` | `guardian.factors.pushNotification.setFcmProvider` | update:guardian_factors | Overwrite FCM configuration |  |
| PUT | `/guardian/factors/push-notification/providers/fcmv1` | `guardian.factors.pushNotification.setFcmv1Provider` | update:guardian_factors | Overwrite FCMV1 configuration |  |
| PUT | `/guardian/factors/push-notification/selected-provider` | `guardian.factors.pushNotification.setProvider` | update:guardian_factors | Update Push Notification configuration |  |
| PUT | `/guardian/factors/push-notification/providers/sns` | `guardian.factors.pushNotification.setSnsProvider` | update:guardian_factors | Configure AWS SNS configuration |  |
| PATCH | `/guardian/factors/push-notification/providers/apns` | `guardian.factors.pushNotification.updateApnsProvider` | update:guardian_factors | Update APNs provider configuration |  |
| PATCH | `/guardian/factors/push-notification/providers/fcm` | `guardian.factors.pushNotification.updateFcmProvider` | update:guardian_factors | Updates FCM configuration |  |
| PATCH | `/guardian/factors/push-notification/providers/fcmv1` | `guardian.factors.pushNotification.updateFcmv1Provider` | update:guardian_factors | Updates FCMV1 configuration |  |
| PATCH | `/guardian/factors/push-notification/providers/sns` | `guardian.factors.pushNotification.updateSnsProvider` | update:guardian_factors | Update AWS SNS configuration |  |
| PUT | `/guardian/factors/{name}` | `guardian.factors.set` | update:guardian_factors | Update multi-factor authentication type |  |
| GET | `/guardian/factors/sms/selected-provider` | `guardian.factors.sms.getSelectedProvider` | read:guardian_factors | Get SMS configuration | ⚠️ deprecated - see description in operations.json |
| GET | `/guardian/factors/sms/templates` | `guardian.factors.sms.getTemplates` | read:guardian_factors | Get SMS enrollment and verification templates | ⚠️ deprecated - see description in operations.json |
| GET | `/guardian/factors/sms/providers/twilio` | `guardian.factors.sms.getTwilioProvider` | read:guardian_factors | Get Twilio SMS configuration |  |
| PUT | `/guardian/factors/sms/selected-provider` | `guardian.factors.sms.setProvider` | update:guardian_factors | Update SMS configuration | ⚠️ deprecated - see description in operations.json |
| PUT | `/guardian/factors/sms/templates` | `guardian.factors.sms.setTemplates` | update:guardian_factors | Update SMS enrollment and verification templates | ⚠️ deprecated - see description in operations.json |
| PUT | `/guardian/factors/sms/providers/twilio` | `guardian.factors.sms.setTwilioProvider` | update:guardian_factors | Update Twilio SMS configuration | ⚠️ deprecated - see description in operations.json |
| GET | `/guardian/settings` | `guardian.get` | read:tenant_settings | Get Guardian Settings |  |
| GET | `/guardian/policies` | `guardian.policies.list` | read:mfa_policies | Get multi-factor authentication policies |  |
| PUT | `/guardian/policies` | `guardian.policies.set` | update:mfa_policies | Update multi-factor authentication policies |  |
| PUT | `/guardian/settings` | `guardian.set` | update:tenant_settings | Set the Guardian Settings |  |

## Enums

- `GuardianFactorNameEnum` (`name` parameter): `push-notification`, `sms`, `email`, `duo`, `otp`, `webauthn-roaming`, `webauthn-platform`, `recovery-code`, `passkey`
