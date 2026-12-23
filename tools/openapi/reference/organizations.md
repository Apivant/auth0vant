# organizations

52 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path | SDK call | Scopes | Summary | Notes |
|---|---|---|---|---|---|
| POST | `/organizations/{id}/client-grants` | `organizations.clientGrants.create` | create:organization_client_grants | Associate a client grant with an organization |  |
| DELETE | `/organizations/{id}/client-grants/{grant_id}` | `organizations.clientGrants.delete` | delete:organization_client_grants | Remove a client grant from an organization |  |
| GET | `/organizations/{id}/client-grants` | `organizations.clientGrants.list` | read:organization_client_grants | Get client grants associated to an organization |  |
| POST | `/organizations/{id}/clients` | `organizations.clients.create` | create:organization_clients | Associate clients with an organization |  |
| DELETE | `/organizations/{id}/clients` | `organizations.clients.delete` | delete:organization_clients | Remove client associations from an organization |  |
| GET | `/organizations/{id}/clients/{client_id}` | `organizations.clients.get` | read:organization_clients | Get an organization client association |  |
| GET | `/organizations/{id}/clients` | `organizations.clients.list` | read:organization_clients | List organization client associations |  |
| PATCH | `/organizations/{id}/clients/{client_id}` | `organizations.clients.update` | update:organization_clients | Update an organization client association |  |
| POST | `/organizations/{id}/connections` | `organizations.connections.create` | create:organization_connections | Add a connection to an organization |  |
| DELETE | `/organizations/{id}/connections/{connection_id}` | `organizations.connections.delete` | delete:organization_connections | Delete a connection from an organization |  |
| GET | `/organizations/{id}/connections/{connection_id}` | `organizations.connections.get` | read:organization_connections | Get a specific connection associated with an organization |  |
| GET | `/organizations/{id}/connections` | `organizations.connections.list` | read:organization_connections | Get connections associated with an organization |  |
| PATCH | `/organizations/{id}/connections/{connection_id}` | `organizations.connections.update` | update:organization_connections | Update a connection for an organization |  |
| POST | `/organizations` | `organizations.create` | create:organizations, create:organization_connections | Create an Organization |  |
| DELETE | `/organizations/{id}` | `organizations.delete` | delete:organizations | Delete organization |  |
| POST | `/organizations/{id}/discovery-domains` | `organizations.discoveryDomains.create` | create:organization_discovery_domains | Create an organization discovery domain |  |
| DELETE | `/organizations/{id}/discovery-domains/{discovery_domain_id}` | `organizations.discoveryDomains.delete` | delete:organization_discovery_domains | Delete an organization discovery domain |  |
| GET | `/organizations/{id}/discovery-domains/{discovery_domain_id}` | `organizations.discoveryDomains.get` | read:organization_discovery_domains | Retrieve an organization discovery domain by ID |  |
| GET | `/organizations/{id}/discovery-domains/name/{discovery_domain}` | `organizations.discoveryDomains.getByName` | read:organization_discovery_domains | Retrieve an organization discovery domain by domain name |  |
| GET | `/organizations/{id}/discovery-domains` | `organizations.discoveryDomains.list` | read:organization_discovery_domains | Retrieve all organization discovery domains |  |
| PATCH | `/organizations/{id}/discovery-domains/{discovery_domain_id}` | `organizations.discoveryDomains.update` | update:organization_discovery_domains | Update an organization discovery domain |  |
| POST | `/organizations/{id}/enabled_connections` | `organizations.enabledConnections.add` | create:organization_connections | Add connections to an organization |  |
| DELETE | `/organizations/{id}/enabled_connections/{connectionId}` | `organizations.enabledConnections.delete` | delete:organization_connections | Delete connections from an organization |  |
| GET | `/organizations/{id}/enabled_connections/{connectionId}` | `organizations.enabledConnections.get` | read:organization_connections | Get an enabled connection for an organization |  |
| GET | `/organizations/{id}/enabled_connections` | `organizations.enabledConnections.list` | read:organization_connections | Get connections enabled for an organization |  |
| PATCH | `/organizations/{id}/enabled_connections/{connectionId}` | `organizations.enabledConnections.update` | update:organization_connections | Update the Connection of an Organization |  |
| GET | `/organizations/{id}` | `organizations.get` | read:organizations, read:organizations_summary | Get organization |  |
| GET | `/organizations/name/{name}` | `organizations.getByName` | read:organizations | Get organization by name |  |
| GET | `/organizations/{organization_id}/groups` | `organizations.groups.list` | read:organization_groups | List the groups that are assigned to the organization. |  |
| POST | `/organizations/{organization_id}/groups/{group_id}/roles` | `organizations.groups.roles.create` | create:organization_group_roles | Assign roles to a group in an organization context. |  |
| DELETE | `/organizations/{organization_id}/groups/{group_id}/roles` | `organizations.groups.roles.delete` | delete:organization_group_roles | Remove roles assigned to a group in an organization context. |  |
| GET | `/organizations/{organization_id}/groups/{group_id}/roles` | `organizations.groups.roles.list` | read:organization_group_roles | List the roles assigned to a group in the context of an organization. |  |
| POST | `/organizations/{id}/invitations` | `organizations.invitations.create` | create:organization_invitations | Create invitations to an organization |  |
| DELETE | `/organizations/{id}/invitations/{invitation_id}` | `organizations.invitations.delete` | delete:organization_invitations | Delete an invitation to an Organization |  |
| GET | `/organizations/{id}/invitations/{invitation_id}` | `organizations.invitations.get` | read:organization_invitations | Get a specific invitation to an Organization |  |
| GET | `/organizations/{id}/invitations` | `organizations.invitations.list` | read:organization_invitations | Get invitations to an organization |  |
| GET | `/organizations` | `organizations.list` | read:organizations, read:organizations_summary | Get organizations |  |
| POST | `/organizations/{id}/members` | `organizations.members.create` | create:organization_members | Add members to an organization |  |
| DELETE | `/organizations/{id}/members` | `organizations.members.delete` | delete:organization_members | Delete members from an organization |  |
| GET | `/organizations/{id}/members/{user_id}/effective-roles` | `organizations.members.effectiveRoles.list` | read:organization_member_effective_roles | List organization member effective roles. |  |
| GET | `/organizations/{id}/members/{user_id}/effective-roles/sources/groups` | `organizations.members.effectiveRoles.sources.groups.list` | read:organization_member_role_source_groups | List organization member role group sources. |  |
| GET | `/organizations/{id}/members` | `organizations.members.list` | read:organization_members | Get members who belong to an organization |  |
| POST | `/organizations/{id}/members/{user_id}/roles` | `organizations.members.roles.assign` | create:organization_member_roles | Assign user roles to an Organization member |  |
| DELETE | `/organizations/{id}/members/{user_id}/roles` | `organizations.members.roles.delete` | delete:organization_member_roles | Delete user roles from an Organization member |  |
| GET | `/organizations/{id}/members/{user_id}/roles` | `organizations.members.roles.list` | read:organization_member_roles | Get user roles assigned to an Organization member |  |
| PUT | `/organizations/{id}/organization-templates/{template_id}` | `organizations.organizationTemplate.assignOrganizationTemplate` | update:organizations | Assign an organization template to an organization |  |
| GET | `/organizations/{id}/organization-templates` | `organizations.organizationTemplate.get` | read:organization_templates, read:organizations | Get organization template for organization |  |
| DELETE | `/organizations/{id}/organization-templates/{template_id}` | `organizations.organizationTemplate.unassignOrganizationTemplate` | update:organizations | Unassign an organization template from an organization |  |
| GET | `/organizations/{organization_id}/roles/{role_id}/groups` | `organizations.roles.groups.list` | read:roles, read:organization_groups | List the groups assigned to a role in the context of an organization |  |
| GET | `/organizations/{id}/roles/{role_id}/members` | `organizations.roles.members.list` | read:roles, read:organization_members | List the members assigned to a role in the context of an organization |  |
| GET | `/organizations/search` | `organizations.search` | read:organizations, read:organizations_summary | Search organizations |  |
| PATCH | `/organizations/{id}` | `organizations.update` | update:organizations | Modify an Organization |  |

## Enums

- `OrganizationSortFieldEnum` (`sort` parameter): `name`, `display_name`, `created_at`
- `SearchParserEnum` (`parser` parameter): `scim`, `lucene`
