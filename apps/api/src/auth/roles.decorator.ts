import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';

export const ROLES_KEY = 'df_required_roles';

/**
 * Déclare les rôles métier autorisés à accéder à une route protégée par RolesGuard.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

