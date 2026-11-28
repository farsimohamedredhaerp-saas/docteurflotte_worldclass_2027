import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@docteurflotte/contracts';
import { RolesGuard } from './roles.guard';

function createMockContext(role?: UserRole): ExecutionContext {
  return {
    getHandler: () => (() => {}),
    getClass: () => class DummyController {},
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('autorise si aucun rôle spécifique n’est exigé sur la route', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createMockContext(UserRole.OPERATOR))).toBe(true);
  });

  it('autorise un rôle inclus dans @Roles(...)', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValue([UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createMockContext(UserRole.FLEET_MANAGER))).toBe(true);
  });

  it('refuse (ForbiddenException) un rôle non autorisé ou absent', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([UserRole.TENANT_ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createMockContext(UserRole.OPERATOR))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(createMockContext(undefined))).toThrow(ForbiddenException);
  });
});

