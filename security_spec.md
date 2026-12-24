# ShellCast Studio Firestore Security Specification

## 1. Data Invariants
1. A creator profile at `/users/{userId}` can only be read, created, updated, or deleted by the authenticated user whose `request.auth.uid == userId`.
2. PII (`email`) is strictly isolated in `/users/{userId}/private/info`, readable and writable only by the verified owner (`list` denied).
3. Users cannot self-assign or escalate their `plan` tier; client writes are strictly constrained to `plan == 'free'`.
4. Every `CloudAvatar` at `/users/{userId}/avatars/{avatarId}` and `ScenePreset` at `/users/{userId}/presets/{presetId}` must have a valid parent `/users/{userId}` document owned by `request.auth.uid` (Master Gate).
5. `ownerId`, `uid`, `id`, and `createdAt` are immutable after creation.
6. All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
7. All writes require `request.auth.token.email_verified == true`.
8. All `list` queries on avatars and presets enforce `resource.data.ownerId == request.auth.uid` rule-side.
9. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, and every string and numeric field is strictly type- and bounds-checked.
10. Unknown/shadow fields are rejected on create via `hasAll` + `hasOnly` and on update via `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Payloads (all MUST return PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `GET /users/userA`.
2. **Self-upgrade plan escalation**: User A creates `/users/userA` with `{ "plan": "pro" }`.
3. **Shadow field injection on profile**: User A creates `/users/userA` with extra field `{ "isAdmin": true }`.
4. **PII blanket read**: User B attempts `GET /users/userA/private/info`.
5. **Unverified email write**: User A with `email_verified: false` attempts `CREATE /users/userA`.
6. **Spoofed avatar ownerId**: User A creates `/users/userA/avatars/av_1` with `{ "ownerId": "userB" }`.
7. **Orphaned avatar without parent profile**: User C without `/users/userC` attempts `CREATE /users/userC/avatars/av_1`.
8. **Invalid color / value poisoning**: User A updates `/users/userA/avatars/av_1` with `{ "primaryColor": "not-a-hex" }`.
9. **Out-of-bounds metalness**: User A creates `/users/userA/avatars/av_1` with `{ "metalness": 99 }`.
10. **Forged client timestamp**: User A creates `/users/userA/avatars/av_1` with `{ "createdAt": "2020-01-01T00:00:00Z" }`.
11. **Mutated immutable field**: User A updates `/users/userA/avatars/av_1` attempting to alter `ownerId` or `createdAt`.
12. **ID poisoning attack**: User A attempts `CREATE /users/userA/avatars/bad$id..with spaces`.
