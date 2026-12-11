# Security Specification & Red Team Audit — GURU CERDAS AI

## 1. Data Invariants
1. **User Profile Isolation (PII)**: `users/{userId}` contains email, NIP, and school details. Only the authenticated owner (`request.auth.uid == userId`) with a verified email (`request.auth.token.email_verified == true`) can read or write their own profile.
2. **Document Ownership**: Every document in `documents/{docId}` MUST have `ownerId == request.auth.uid` on creation, and `ownerId` is immutable. Non-owners can only `get` a document if `resource.data.isShared == true`; private drafts (`isShared == false`) are strictly owner-only.
3. **Subcollection Master Gate**: `documents/{docId}/revisions/{revisionId}` MUST verify via `get(/databases/$(database)/documents/documents/$(docId)).data.ownerId == request.auth.uid` so ownership cannot be bypassed on revisions.
4. **CP Bank, Media Items, and Activity Logs**: Strictly owner-scoped (`ownerId == request.auth.uid`) on `get`, `list`, `create`, `update`, and `delete`.
5. **Temporal Integrity**: `createdAt == request.time` on `create`, `createdAt == existing().createdAt` and `updatedAt == request.time` on `update`.
6. **Path & Size Guards**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars), every string has explicit `.size()` bounds, and arrays are capped (`<= 30`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection**: Create `users/{uid}` with extra field `isAdmin: true`. Rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on Create**: Create `documents/doc1` with `ownerId: "victim_uid"`. Rejected by `data.ownerId == request.auth.uid`.
3. **Email Spoofing (Unverified Email)**: Write with `email_verified: false`. Rejected by `request.auth.token.email_verified == true`.
4. **Cross-User PII Read**: User B calls `get(/users/userA)`. Rejected by `request.auth.uid == userId`.
5. **Blanket List Scraping**: User B runs `list` on `documents` without filtering `ownerId == uid` (or trying to read User A's private docs). Rejected by `allow list: if isSignedIn() && (resource.data.ownerId == request.auth.uid || resource.data.isShared == true)`.
6. **Immutable Field Tampering**: Update `documents/doc1` changing `ownerId` or `createdAt`. Rejected by `incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`.
7. **ID Poisoning**: Create `documents/../../evil` or 500-char ID. Rejected by `isValidId(docId)`.
8. **Timestamp Forgery**: Create `documents/doc1` with backdated `createdAt`. Rejected by `incoming().createdAt == request.time`.
9. **Orphaned Revision Injection**: User B writes to `documents/userA_doc/revisions/rev1` with `ownerId: userB`. Rejected by Master Gate `get()` checking parent `ownerId == request.auth.uid`.
10. **Oversized String Exhaustion**: Write `title` of 5,000 chars. Rejected by `data.title.size() <= 300`.
11. **Array Type Poisoning**: Write `tujuanPembelajaran: [12345]` in `cpBank`. Rejected by `data.tujuanPembelajaran.size() <= 30` and first-element string guard.
12. **Ghost Update on Media/Logs**: Attempt `affectedKeys()` outside allowed update fields on `documents/{docId}` or `users/{userId}`. Rejected by `affectedKeys().hasOnly(...)`.
