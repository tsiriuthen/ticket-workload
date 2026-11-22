/** Events published by the organizations module. Nothing consumes them in REQ-001; later REQs will. */

export const ORGANIZATION_CREATED = 'organization.created.v1';

export interface OrganizationCreatedV1 {
  organizationId: string;
  createdBy: string;
  createdAt: string; // ISO 8601, UTC
}
