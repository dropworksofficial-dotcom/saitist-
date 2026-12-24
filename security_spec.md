# SiteStar Firestore Security Specification

## 1. Data Invariants
1. Every document across `site_profiles`, `inventory_items`, `inventory_logs`, `attendance_records`, `site_messages`, `daily_reports`, and `checklist_items` is strictly owned by a single verified user (`ownerId == request.auth.uid`).
2. No unauthenticated or unverified-email account may read, list, create, update, or delete any document.
3. Every `inventory_logs` entry must reference an existing or atomically created `inventory_items` document owned by the same user, and `balanceAfter` must match the parent item's post-batch `currentStock`.
4. `inventory_logs` records are append-only audit logs (no client-side edits; owner may delete only when cleaning up an item/entry).
5. `daily_reports` marked `status == 'finalized'` are terminally locked and cannot be modified by clients.
6. All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
7. No base64 images or videos are persisted in Firestore documents; only bounded `mediaId`, `mediaKind`, and `mediaName` descriptors are allowed.
8. `customTrades` on `attendance_records` is bounded to at most 12 entries.
9. `checklist_items` enforce strict text bounds (1..300 chars), boolean `done`, immutable `ownerId` and `createdAt`, and allow-listed update actions (`toggle done` or `edit text`).

## 2. Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Inventory**: Create `/inventory_items/item_1` with `ownerId: "victim_uid"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Create `/inventory_items/item_1` adding `isVerified: true`. Expected: `PERMISSION_DENIED`.
3. **Negative Stock Manipulation**: Update `/inventory_items/item_1` setting `currentStock: -50`. Expected: `PERMISSION_DENIED`.
4. **Orphaned Usage Log**: Create `/inventory_logs/log_1` referencing nonexistent `itemId: "ghost_item"`. Expected: `PERMISSION_DENIED`.
5. **Desynced Balance Log**: Create `/inventory_logs/log_1` with `balanceAfter: 9999` while item `currentStock` after batch is `1750`. Expected: `PERMISSION_DENIED`.
6. **Unverified Email Spoof**: Write any document with `request.auth.token.email_verified: false`. Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/site_messages/<150-char-invalid-id$!>`. Expected: `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create `/site_messages/msg_1` with client `createdAt` in the past. Expected: `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Update a `/daily_reports/rep_1` whose existing `status` is `'finalized'`. Expected: `PERMISSION_DENIED`.
10. **Cross-Tenant List Scrape**: Run `list` query on `/inventory_items` without scoping `ownerId == request.auth.uid`. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update `/attendance_records/att_1` setting `shiftNote` to a 5,000-character string. Expected: `PERMISSION_DENIED`.
12. **Unbounded Array Attack**: Update `/attendance_records/att_1` with 25 entries in `customTrades`. Expected: `PERMISSION_DENIED`.

## 3. Verification Matrix
All 12 adversarial payloads are enforced directly by `firestore.rules` via:
- `isVerifiedUser()` (`request.auth != null && request.auth.token.email_verified == true`)
- `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128)
- `isValid[Entity](incoming())` wrapping both `create` and `update`
- Strict `hasAll` / `hasOnly` on `create` and `diff(existing()).affectedKeys().hasOnly(...)` on `update`
- `getAfter()` atomic balance check on `inventory_logs` creation
- Terminal status gate (`existing().status != 'finalized'`) on `daily_reports` updates
- `resource.data.ownerId == request.auth.uid` on every `allow list`
