export type Role = 'guest' | 'user' | 'moderator' | 'admin'

export type Permission =
  | 'problem:create'
  | 'solution:create'
  | 'session:read-own'
  | 'session:revoke-own'
  | 'user:change-role'
  | 'report:review'

const ROLE_PERMISSIONS: Record<Exclude<Role, 'guest'>, readonly Permission[]> = {
  user: ['problem:create', 'solution:create', 'session:read-own', 'session:revoke-own'],
  moderator: [
    'problem:create', 'solution:create', 'session:read-own', 'session:revoke-own', 'report:review',
  ],
  admin: [
    'problem:create', 'solution:create', 'session:read-own', 'session:revoke-own',
    'user:change-role', 'report:review',
  ],
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return role !== 'guest' && ROLE_PERMISSIONS[role].includes(permission)
}
