# VyapaarVoice AI — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every shop document (`/shops/{shopId}`) and its subcollections (`/sales`, `/expenses`, `/inventory`, `/credits`, `/voiceLogs`) can ONLY be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == shopId` and `data.ownerId == request.auth.uid`.
2. **Master Gate**: Subcollection reads/writes verify the parent `/shops/{shopId}` document exists and is owned by `request.auth.uid` (and `list` queries enforce `resource.data.ownerId == request.auth.uid` without `get()`/`exists()` inside `allow list`).
3. **Strict Schema & Bounds**: Every string field enforces `.size()` limits; numeric amounts (`amount`, `unitPrice`, `quantity`, `totalCredit`, `paidAmount`) enforce valid non-negative/positive ranges; dates enforce `^\d{4}-\d{2}-\d{2}$`; document IDs enforce `^[a-zA-Z0-9_\-]+$` and `<= 128` chars.
4. **Immutable Ownership & Temporal Integrity**: `ownerId` and `createdAt` are immutable on update; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **No Shadow Fields**: `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `diff(existing()).affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` attempting `get /shops/uid1/sales/s1`.
2. **Unverified Email Spoof**: `request.auth.uid == 'uid1'` with `email_verified: false` creating a sale.
3. **Cross-Tenant Read**: `uid2` listing `/shops/uid1/sales`.
4. **OwnerId Spoofing on Create**: `uid1` creating `/shops/uid1/sales/s1` with `ownerId: "uid2"`.
5. **Shadow Ghost Field**: `uid1` creating `/shops/uid1/sales/s1` with extra `isAdmin: true`.
6. **ID Poisoning**: `uid1` creating `/shops/uid1/sales/${'a'.repeat(500)}` or invalid chars `bad/id`.
7. **1MB String Exhaustion**: `uid1` creating `/shops/uid1/sales/s1` with `itemSummary` of length 5000.
8. **Negative Sale Amount**: `uid1` creating `/shops/uid1/sales/s1` with `amount: -500`.
9. **Client Timestamp Tampering**: `uid1` creating `/shops/uid1/sales/s1` with forged past `createdAt`.
10. **Immutable OwnerId Mutation**: `uid1` updating `/shops/uid1/sales/s1` to change `ownerId`.
11. **Paid Exceeding Total Credit**: `uid1` updating `/shops/uid1/credits/c1` with `paidAmount > totalCredit`.
12. **PII Blanket Read**: `uid2` attempting `get /shops/uid1` (contains owner phone/address).
