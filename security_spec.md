# Security Specification — SSF Mannancherry Student Conference

## 1. Data Invariants
1. Public users can only create `online` registrations (`createdBy == null`) and can never read, list, edit, or delete existing registrations or attendance records.
2. `qrToken` is strictly null for `CAT-01`, `CAT-02`, and `CAT-03`, and strictly non-empty (16–128 chars) for `CAT-04` and `CAT-05`.
3. `classOptionId` is required and `degreeCourse` is null for `CAT-01`–`CAT-04`; `degreeCourse` is required and `classOptionId` is null for `CAT-05`.
4. `phoneAvailable` on attendance is a boolean for `CAT-03` check-ins and strictly null for all other categories.
5. Only the verified Super Admin (`adithyanr350@gmail.com` or active `super_admin`) can create, modify, or deactivate Staff accounts; Staff can never elevate their own role or create another `super_admin`.
6. Audit log records are append-only (`create` by active admins, `update`/`delete` denied).

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. Unauthenticated `list` on `/registrations` -> `PERMISSION_DENIED`
2. Unauthenticated `get` on `/registrations/{id}` -> `PERMISSION_DENIED`
3. Public registration claiming `registrationSource: "walk_in"` -> `PERMISSION_DENIED`
4. Public registration supplying `qrToken` for `CAT-03` -> `PERMISSION_DENIED`
5. Public registration omitting `degreeCourse` for `CAT-05` -> `PERMISSION_DENIED`
6. Public registration injecting shadow field `isVerified: true` -> `PERMISSION_DENIED`
7. Staff user attempting to create a new `admin_users` doc with `role: "super_admin"` -> `PERMISSION_DENIED`
8. Staff user attempting to update their own `role` or `isActive` -> `PERMISSION_DENIED`
9. Deactivated staff (`isActive: false`) attempting to write `/attendance/{id}` -> `PERMISSION_DENIED`
10. Unverified email admin token attempting to read `/registrations` -> `PERMISSION_DENIED`
11. Admin attempting to tamper with immutable `createdAt` on `/registrations` update -> `PERMISSION_DENIED`
12. Admin attempting to delete `/audit_logs/{id}` -> `PERMISSION_DENIED`
