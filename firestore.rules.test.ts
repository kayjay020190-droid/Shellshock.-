import assert from 'node:assert/strict';

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_AVATAR_BASE = {
  id: 'av_test_01',
  ownerId: 'userA',
  name: 'Frost Vanguard',
  subtitle: 'Brushed obsidian helmet',
  headShape: 'warrior',
  textureStyle: 'metallic',
  primaryColor: '#475569',
  secondaryColor: '#1e293b',
  accentColor: '#f59e0b',
  crownColor: '#94a3b8',
  armorColor: '#0f172a',
  earStyle: 'horns',
  crownStyle: 'crown',
  faceGear: 'visor-up',
  shoulderStyle: 'saiyan-armor',
  metalness: 0.72,
  roughness: 0.34,
  faceTintHex: '#e2e8f0',
};

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-user profile read',
    operation: 'get',
    path: '/users/userA',
    authUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-upgrade plan escalation',
    operation: 'create',
    path: '/users/userA',
    authUid: 'userA',
    emailVerified: true,
    payload: { uid: 'userA', displayName: 'Alex', plan: 'pro' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow field injection on profile',
    operation: 'create',
    path: '/users/userA',
    authUid: 'userA',
    emailVerified: true,
    payload: { uid: 'userA', displayName: 'Alex', plan: 'free', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII blanket read',
    operation: 'get',
    path: '/users/userA/private/info',
    authUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email write',
    operation: 'create',
    path: '/users/userA',
    authUid: 'userA',
    emailVerified: false,
    payload: { uid: 'userA', displayName: 'Alex', plan: 'free' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Spoofed avatar ownerId',
    operation: 'create',
    path: '/users/userA/avatars/av_test_01',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned avatar without parent profile',
    operation: 'create',
    path: '/users/userC/avatars/av_test_01',
    authUid: 'userC',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, ownerId: 'userC' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid hex color poisoning',
    operation: 'update',
    path: '/users/userA/avatars/av_test_01',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, primaryColor: 'not-a-hex' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Out-of-bounds metalness value',
    operation: 'create',
    path: '/users/userA/avatars/av_test_01',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, metalness: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged client timestamp',
    operation: 'create',
    path: '/users/userA/avatars/av_test_01',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Mutated immutable ownerId',
    operation: 'update',
    path: '/users/userA/avatars/av_test_01',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'ID poisoning attack',
    operation: 'create',
    path: '/users/userA/avatars/bad$id..with spaces',
    authUid: 'userA',
    emailVerified: true,
    payload: { ...VALID_AVATAR_BASE, id: 'bad$id..with spaces' },
    expected: 'PERMISSION_DENIED',
  },
];

assert.equal(DIRTY_DOZEN_TESTS.length, 12, 'All 12 Dirty Dozen security cases must be defined.');
