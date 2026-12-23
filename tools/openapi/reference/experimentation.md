# experimentation

22 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                                   | SDK call                                         | Scopes                 | Summary                                          | Notes |
| ------ | ------------------------------------------------------ | ------------------------------------------------ | ---------------------- | ------------------------------------------------ | ----- |
| POST   | `/experimentation/experiments/{id}/advance-ramp`       | `experimentation.experiments.advanceRamp`        | update:experimentation | Advance the rollout level of a ramp experiment.  |       |
| POST   | `/experimentation/experiments`                         | `experimentation.experiments.create`             | create:experimentation | Create an experiment for the Experiment Center.  |       |
| DELETE | `/experimentation/experiments/{id}`                    | `experimentation.experiments.delete`             | delete:experimentation | Delete an experiment.                            |       |
| GET    | `/experimentation/experiments/{id}`                    | `experimentation.experiments.get`                | read:experimentation   | Get an experiment by ID.                         |       |
| GET    | `/experimentation/experiments`                         | `experimentation.experiments.list`               | read:experimentation   | List experiments for the tenant.                 |       |
| PATCH  | `/experimentation/experiments/{id}`                    | `experimentation.experiments.update`             | update:experimentation | Update an experiment.                            |       |
| POST   | `/experimentation/experiments/{id}/validate`           | `experimentation.experiments.validate`           | read:experimentation   | Validate an experiment.                          |       |
| POST   | `/experimentation/feature-flags`                       | `experimentation.featureFlags.create`            | create:experimentation | Create a feature flag for the Experiment Center. |       |
| DELETE | `/experimentation/feature-flags/{id}`                  | `experimentation.featureFlags.delete`            | delete:experimentation | Delete a feature flag.                           |       |
| GET    | `/experimentation/feature-flags/{id}`                  | `experimentation.featureFlags.get`               | read:experimentation   | Get a feature flag by ID.                        |       |
| GET    | `/experimentation/feature-flags`                       | `experimentation.featureFlags.list`              | read:experimentation   | List feature flags for the tenant.               |       |
| PATCH  | `/experimentation/feature-flags/{id}`                  | `experimentation.featureFlags.update`            | update:experimentation | Update a feature flag.                           |       |
| POST   | `/experimentation/feature-flags/{id}/variations`       | `experimentation.featureFlags.variations.create` | create:experimentation | Create a variation for a feature flag.           |       |
| DELETE | `/experimentation/feature-flags/{id}/variations/{vid}` | `experimentation.featureFlags.variations.delete` | delete:experimentation | Delete a variation.                              |       |
| GET    | `/experimentation/feature-flags/{id}/variations/{vid}` | `experimentation.featureFlags.variations.get`    | read:experimentation   | Get a variation by ID.                           |       |
| GET    | `/experimentation/feature-flags/{id}/variations`       | `experimentation.featureFlags.variations.list`   | read:experimentation   | List all variations for a feature flag.          |       |
| PATCH  | `/experimentation/feature-flags/{id}/variations/{vid}` | `experimentation.featureFlags.variations.update` | update:experimentation | Update a variation.                              |       |
| POST   | `/experimentation/segments`                            | `experimentation.segments.create`                | create:experimentation | Create a segment for the Experiment Center.      |       |
| DELETE | `/experimentation/segments/{id}`                       | `experimentation.segments.delete`                | delete:experimentation | Delete a segment.                                |       |
| GET    | `/experimentation/segments/{id}`                       | `experimentation.segments.get`                   | read:experimentation   | Get a segment by ID.                             |       |
| GET    | `/experimentation/segments`                            | `experimentation.segments.list`                  | read:experimentation   | List segments for the tenant.                    |       |
| PATCH  | `/experimentation/segments/{id}`                       | `experimentation.segments.update`                | update:experimentation | Update a segment.                                |       |

## Enums

- `ExperimentStatusEnum` (`status` parameter): `draft`, `active`, `paused`, `completed`, `archived`
- `FeatureFlagStatusEnum` (`status` parameter): `draft`, `active`, `archived`
- `FeatureFlagTypeEnum` (`type` parameter): `auth0`, `self`
- `SegmentStatusEnum` (`status` parameter): `active`, `archived`
- `SegmentTypeFilterEnum` (`type` parameter): `auth0`, `self`
