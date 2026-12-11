# Product Requirements Document (PRD)

## SSF Mannancherry Student Conference Registration and Attendance Platform

| Attribute | Value |
| --- | --- |
| Version | 4.0 |
| Status | Revised requirements — ready for implementation planning |
| Organizer | SSF Mannancherry |
| Official event name | വിദ്യാർത്ഥി സമ്മേളനം |
| Event name (English) | Student Conference |
| Event date | Sunday, 20 December 2026 |
| Start time | 2:00 PM IST |
| Venue | SNDP Hall, Chiyamveli |
| Organizer contact | 8089920551 |
| Time zone | Asia/Kolkata |
| Database and authentication | Supabase (PostgreSQL and Supabase Auth) |
| Deployment | Vercel |

## 1. Product Overview

Build a mobile-first web application for the SSF Mannancherry Student Conference. The platform consists of three primary components:

1. Public event landing page.
2. Category-based student registration form.
3. Secure admin portal for registration management, event-day walk-in registration, attendance, analytics and staff account management.

Participants must first select their student category and SSF unit. The application must then display a category-specific registration form. Plus One, Plus Two and degree students must receive a downloadable, unique QR code after successful registration. At the event registration desk, administrators scan these QR codes to mark attendance. Authorized manual check-in is available if an eligible student loses their QR code or cannot present a scannable code, and for direct event-day walk-in check-in. Students in Classes 1–4, 5–7 and 8–10 are checked in manually. For Classes 8–10, the administrator must additionally record whether the student has a phone with them at the event.

On the event day, authorized staff can register previously unregistered students at the desk and check them in. A single Super Admin account manages subordinate Staff accounts; Staff have the same operational access as the Super Admin, except for account management.

## 2. Objectives

- Simplify registration for students and guardians.
- Organize registrations by category, class or degree course, and SSF unit.
- Enable efficient QR-based and manual attendance marking at the registration desk.
- Record phone availability for students in Classes 8–10 during check-in.
- Provide administrators with accurate registration and attendance analytics.
- Prevent unauthorized access to participant data and duplicate attendance marking.
- Support event-day walk-in registration and individual, accountable staff access.

## 3. User Roles

| Role | Responsibilities |
| --- | --- |
| Participant / Guardian | View event details, register a student and download a QR code when eligible. |
| Super Admin | Single privileged account with full platform access, including staff account management. |
| Staff | Individually assigned username and password; full operational access to registrations, walk-ins, attendance and analytics, but no staff account management. |

Public participants do not need an account. The term **administrator** throughout this PRD refers to either an active Super Admin or an active Staff user unless a requirement explicitly restricts it to the Super Admin.

### 3.1 Permission Matrix

| Capability | Super Admin | Staff |
| --- | --- | --- |
| View, search and filter registrations | Yes | Yes |
| Register walk-in participants | Yes | Yes |
| Scan QR codes and mark manual attendance | Yes | Yes |
| View analytics | Yes | Yes |
| Edit registrations, export CSV, manage units and registration settings, correct attendance (if approved and enabled) | Yes | Yes |
| Create, list or manage subordinate staff accounts | Yes | No |
| Reset another staff user's password or deactivate their account | Yes | No |
| Change own password and sign out | Yes | Yes |
| Create or promote another Super Admin | No | No |

Staff account management includes creation, listing, password reset and deactivation. These lifecycle controls are implementation security defaults; operational permissions are otherwise identical. No additional role or per-unit restriction is required. Exactly one Super Admin account is provisioned securely before launch; recovery must restore that account rather than create a second active Super Admin.

## 4. Student Categories and Registration Rules

| ID | Category | Class / Course Input | Institution Input | QR Download | Primary Attendance Method | Phone Availability at Check-in |
| --- | --- | --- | --- | --- | --- | --- |
| CAT-01 | Classes 1–4 | Class 1, 2, 3 or 4 | School name | No | Manual | Not collected |
| CAT-02 | Classes 5–7 | Class 5, 6 or 7 | School name | No | Manual | Not collected |
| CAT-03 | Classes 8–10 | Class 8, 9 or 10 | School name | No | Manual | Ask Yes or No |
| CAT-04 | Plus One & Plus Two | Plus One (Class 11) or Plus Two (Class 12) | School / institution name | Yes | QR scan; manual fallback or direct walk-in check-in | Expected to have a phone; no question |
| CAT-05 | Degree | Free-text degree course details | College / institution name | Yes | QR scan; manual fallback or direct walk-in check-in | Expected to have a phone; no question |

For degree students, a required text box replaces the class dropdown. Example entries: `B.Com`, `BSc Computer Science`, `BA English – Second Year`. Course year is not a separate mandatory field.

The required contact phone number collected during registration is distinct from whether the student physically has a phone at the event. Younger students may register using a parent or guardian's contact number. A student's contact number must not be used to infer phone availability at check-in.

## 5. SSF Unit Master List

The unit selector must contain the following 20 organizer-provided units, sorted alphabetically (A–Z). Preserve the spelling exactly as supplied.

| No. | Unit |
| ---: | --- |
| 1 | Adivaram |
| 2 | Ambalakkadav |
| 3 | Ambanakulangara |
| 4 | Chiyamveli |
| 5 | Darul Huda |
| 6 | Komalapuram |
| 7 | Kunnapally |
| 8 | Kuppezham |
| 9 | Mannancherry North |
| 10 | Mannancherry South |
| 11 | Muhamma |
| 12 | Muryamveli |
| 13 | Nethaji |
| 14 | North Aryad |
| 15 | Padinjare Palli |
| 16 | Pappaly |
| 17 | Ponnad |
| 18 | South Aryad |
| 19 | Thafreejiyya |
| 20 | Thayyilveli |

Seed the list in Supabase before launch. The public form must allow selection only from active units, not arbitrary unit names. The proposed admin unit-management feature must preserve historical records when a unit is deactivated.

## 6. Functional Requirements

### 6.1 Public Landing Page

**Route:** `/`

- Display the official event name, SSF Mannancherry branding, Sunday, 20 December 2026, and 2:00 PM IST.
- Display the venue (SNDP Hall, Chiyamveli) and organizer contact number (8089920551), with a tap-to-call link on supported devices. Display the event description when approved.
- Display an overview of all five student categories.
- Provide a prominent `Register Now` button linking to `/register`.
- Provide responsive layouts for mobile, tablet and desktop.
- If registration is closed, display an appropriate message and disable public submission on both client and server.

The official Malayalam event title may appear as branding. The rest of this PRD is written in English. The venue and organizer contact details are confirmed.

### 6.2 Registration Form

**Route:** `/register`

#### Step 1 — Select Category and Unit

| Field | Input | Required |
| --- | --- | --- |
| Student Category | Single-select from five supported categories | Yes |
| SSF Unit | Alphabetically sorted searchable dropdown | Yes |

Both fields must be selected before the student-detail form is displayed. Neither field should silently default to a participant's selection.

#### Step 2 — Enter Student Details

| Field | Input | Required | Validation |
| --- | --- | --- | --- |
| Full Name | Text | Yes | Trim surrounding whitespace; support Unicode names. |
| Class | Dropdown | Yes for CAT-01 through CAT-04 | Accept only class options for the selected category. |
| Degree Course Details | Text box | Yes for CAT-05 only | Non-empty after trimming; allow course name and optional year. |
| School / College Name | Text | Yes | Non-empty; category-appropriate label. |
| Phone Number | Telephone | Yes | Validate and normalize the supported number format. |

- Retain the selected category and unit and allow the participant to return to Step 1.
- Reset incompatible class/course fields when the category changes.
- Do not ask about physical phone availability in the public registration form.
- Validate category, unit, class/course and all required fields on the server.
- Prevent double submissions and retry-related duplicate records using an idempotency mechanism.
- Shared guardian phone numbers must be allowed; phone number alone is not a unique participant identifier.
- Show field-specific validation errors and preserve input on recoverable failures.

#### Step 3 — Confirmation

- Save the registration before displaying success.
- Assign a unique human-readable registration code.
- Display the registration code, confirmation message and event information (date, start time, venue and organizer contact).
- For CAT-04 and CAT-05, generate and display a unique QR code and a `Download QR Code` button.
- For CAT-01, CAT-02 and CAT-03, show standard confirmation without a QR code.
- Instruct QR-eligible students to save their QR image and present it at the registration desk on the event date.
- If QR rendering or download fails, allow retry without creating a new registration.

### 6.3 QR Code Generation and Download

**Eligible categories:** Plus One & Plus Two and Degree only.

- Generate a unique cryptographically random, opaque QR token on the server for every eligible registration.
- Generate no QR token for ineligible registrations.
- The QR payload must not contain a student's name, phone number, unit, institution or other personal information.
- The QR token must identify exactly one active registration and be validated against Supabase by an authorized admin operation.
- Provide a mobile-compatible PNG download; this file format is a proposed implementation default.
- Repeated downloads for the same registration must produce a code with the same valid token unless it has been revoked or replaced.
- QR eligibility must be enforced by the backend, not merely by hiding a UI button.
- Possession of a QR code must not grant access to administrative features or public access to registration details.
- Public confirmation and QR retrieval, if enabled, must use an unguessable, scoped access mechanism; never expose participant records by sequential registration code.

A QR code is an attendance lookup credential, not proof of identity. At the registration desk, the administrator must verify the displayed participant details before confirming attendance.

### 6.4 Secure Admin Portal

**Routes:** `/admin/login`, `/admin`, `/admin/registrations`, `/admin/attendance`, `/admin/analytics`, `/admin/walk-in`, `/admin/staff` (proposed route structure).

#### Authentication and Authorization

- Use Supabase Auth for administrator authentication. Both roles sign in using a unique username and password. Implement username resolution in a protected server-side authentication flow using an internal unique authentication identifier if necessary; do not expose internal identifiers or use real staff email addresses without approval.
- Provision exactly one Super Admin through a secure deployment/bootstrap procedure. Disable public admin signup and role self-assignment.
- Enforce the two roles (`super_admin`, `staff`) on every protected operation. Staff must be rejected from all staff-management APIs and database operations, including direct requests and attempts to modify their own role.
- Check account active status on every protected operation, including requests from previously authenticated sessions.
- Allow only approved admin accounts to access admin routes and perform administrative operations.
- Enforce administrative authorization on the server and at the database access layer.
- Support logout and secure session management.
- Do not expose administrator credentials, privileged database keys or participant records to the public client. Restrict Staff with a pending first-login password change to credential change and logout until completed.

#### Staff Account Management — Super Admin Only

**Route:** `/admin/staff`

- Provide a staff list and `Create Staff Account` action visible only to the Super Admin.
- Require a unique username (case-insensitive) and a strong initial password supplied by the Super Admin. A display name may be collected for identification at the desk.
- Create the Supabase Auth identity and associated `staff` role through a privileged server-only operation. Do not allow the caller to choose a privileged role. Handle partial provisioning failures safely so no unauthorized account is activated.
- Allow the Super Admin to provide the username and initial password to the staff member securely. Never store plaintext passwords, display previously saved passwords or include passwords in logs or analytics.
- Security defaults adopted for the implementation: require a password change on first sign-in; allow the Super Admin to reset staff passwords and deactivate or reactivate staff accounts; allow each user to change their own password. Password reset and deactivation must revoke affected sessions or otherwise prevent their continued authorized use.
- Keep historical registration and attendance attribution when a staff account is deactivated. Do not delete staff identities referenced by operational records.
- Hide account-management navigation for Staff, and independently enforce access restrictions on the backend and database. The Super Admin cannot create a second Super Admin through the portal.
- Record staff creation, password resets, and account status changes in a security audit trail without recording credentials.

#### Registration Management

The administrator must be able to view registered participants, search, filter and inspect individual records. The following table columns are required:

- Registration code, full name, category, class or degree course, SSF unit, institution, contact phone number, registration time, registration source (online or walk-in), QR eligibility, attendance status, check-in time and phone availability where applicable.

Search by participant name, contact number or registration code. Filter by unit, category, school class, registration source and attendance status. Degree course search may use free-text matching.

Proposed operational features include authorized registration edits, filtered CSV export, registration opening/closing controls and unit management. Audit registration edits and invalidate incompatible QR tokens when a category changes. Do not allow category changes after check-in without an authorized correction workflow that preserves attendance consistency and audit history.

### 6.5 Attendance Management

**Route:** `/admin/attendance`

Provide two attendance workflows in the same protected admin portal: QR scanning and manual check-in.

#### A. QR-Based Check-in — CAT-04 and CAT-05

1. Administrator opens the QR scanner on a camera-enabled device.
2. Administrator scans the QR code displayed on the student's phone or saved image.
3. Server validates the token, eligibility and associated registration.
4. Display participant name, category, class/course, unit and current attendance status for verification.
5. Administrator confirms `Mark Present`.
6. Server atomically records attendance, check-in timestamp, administrator ID and method `qr`.
7. Display a clear success message and allow the administrator to scan the next participant.

The scanner must support camera permission handling and give clear feedback for invalid, revoked, ineligible or already-used QR tokens. A repeated scan must show `Already checked in` with the existing check-in timestamp and must not create a second attendance record or change the original timestamp.

#### B. Manual Check-in — CAT-01, CAT-02 and CAT-03

1. Administrator searches or filters the registered participant list by name, unit, category or registration code.
2. Administrator selects the correct participant and reviews their details.
3. For Classes 1–4 and 5–7, administrator confirms `Mark Present` directly.
4. For Classes 8–10, display the required question: **Does the student have a phone with them at the conference?** Options: `Yes` and `No`. Neither option is preselected.
5. Do not permit Classes 8–10 check-in until a phone availability answer is selected.
6. Server atomically records attendance, check-in timestamp, administrator ID, method `manual` and, where applicable, the phone availability response.
7. Display a success message or an `Already checked in` state.

Do not display the phone availability question for other categories. Plus One, Plus Two and degree students are expected to have phones; this expectation is not a measured attendance field. Store phone availability as null for those categories rather than fabricating a verified Yes response.

#### C. Manual Fallback and Exception Handling

- Manual fallback is a confirmed MVP requirement for QR-eligible students who lose their QR code or cannot present a scannable code. The administrator searches by name, unit, category or registration code, verifies the existing participant record, selects a fallback reason (e.g., lost QR code), and confirms `Mark Present`. Record method `manual`, fallback reason, admin ID and server timestamp. Do not create a new registration or ask the phone availability question. For a newly registered walk-in, the same manual method is permitted with a walk-in desk reason. Enforce the same duplicate check-in protection as QR scanning.
- If scanning or saving fails, show an error and retry option. Do not indicate attendance success until the server confirms the write.
- Proposed operational safeguard (pending approval): provide authorized attendance correction or undo with a required reason and audit log. Repeated or simultaneous check-ins must not inflate totals.
- An unregistered walk-in must first be registered through the authorized event-day workflow in Section 6.7. Do not create duplicate registrations for existing participants who have lost their QR code.
- The MVP assumes an internet-connected registration desk. Offline synchronization is not included unless explicitly approved.

### 6.6 Admin Dashboard and Analytics

**Routes:** `/admin` and `/admin/analytics`

Provide a real-time-on-refresh view of the following metrics; automatic periodic refresh is a proposed enhancement.

| Metric | Definition |
| --- | --- |
| Total registrations | Count of saved, valid participant registrations. |
| Online registrations | Count of registrations with source `online`. |
| Walk-in registrations | Count of registrations with source `walk_in`. |
| Walk-in attendance | Count of walk-in registrations currently marked present. |
| Total present | Count of registrations currently marked present. |
| Not checked in | Total registrations minus total present. |
| Attendance rate | Total present / total registrations × 100. |
| QR-eligible registrations | Count of registrations in CAT-04 and CAT-05. |
| QR check-ins | Present registrations with attendance method `qr`. |
| Manual check-ins | Present registrations with attendance method `manual`, including authorized fallback. |
| Classes 8–10 with phones | Present CAT-03 registrations with phone availability = Yes. |
| Classes 8–10 without phones | Present CAT-03 registrations with phone availability = No. |

If the registration denominator is zero, display the attendance rate as `N/A` rather than dividing by zero. Before the event ends, participants who have not checked in should be labeled `Not checked in`, not definitively `Absent`.

Required breakdowns:

- Registrations, attendance counts and attendance rate by each student category.
- Registrations, attendance counts and attendance rate by each SSF unit, including units with zero registrations.
- Class-wise breakdown for Classes 1–12 (Plus One and Plus Two displayed by their category labels).
- Degree registration and attendance counts; optional free-text course breakdown without assuming that spelling variations represent distinct programs.
- Phone availability breakdown for present Classes 8–10 students only.
- Attendance method breakdown (QR versus manual).
- Registration and attendance breakdown by source (online versus walk-in).

Provide category, unit and registration source filters, clear metric labels and a last-updated timestamp. When a filter is selected, calculate numerator and denominator from the same filtered population. Proposed presentation: summary cards, category/unit bar charts and a sortable unit attendance table. Filtered CSV export is a proposed operational feature.

### 6.7 Event-Day Walk-in Registration

**Route:** `/admin/walk-in`

**Policy:** Students who have not registered online may register in person at the registration desk on 20 December 2026. Both the Super Admin and Staff can create walk-in registrations. Walk-in registration remains available even if public online registration is closed. As an implementation default, the backend restricts walk-in creation to the event date in Asia/Kolkata; the exact desk operating hours and any capacity limit remain subject to organizer approval.

#### Desk Workflow

1. Open `Walk-in Registration` from the admin dashboard or attendance page.
2. Search existing registrations using name, unit, contact number or registration code to avoid duplicate registrations. If the student already exists, open the existing record and proceed to attendance instead.
3. Select category and unit, then enter the same required student details and category-specific class/course fields as the public registration form.
4. Validate all fields on the server and save a new registration with source `walk_in`, the authenticated creator's ID, a unique registration code and a server-generated timestamp. Apply idempotency to retries. Do not treat a shared guardian phone number as proof of duplication.
5. Display confirmation. Offer QR download for Plus One, Plus Two and degree students; do not generate QR codes for other categories.
6. Offer `Mark Present` immediately after successful registration. A walk-in registration alone does not mark attendance. For Classes 8–10, require the same mandatory physical phone availability Yes/No question at check-in. For QR-eligible students, allow QR scanning or direct manual check-in with a recorded reason such as `walk-in at registration desk` without requiring them to download and scan a code first. Do not ask the phone availability question for other categories.
7. Save attendance atomically with the administrator ID, timestamp and method. If attendance fails after registration succeeds, retain the registration and allow the existing record to be checked in without creating another registration.
8. Show the result and refresh dashboard metrics. Both online and walk-in participants must count towards registration and attendance totals; source-specific counts must also be available.

No participant account, separate walk-in category or payment is required. Walk-in registrations follow the same data validation, privacy safeguards and duplicate attendance rules as online registrations. The immediate manual check-in option for QR-eligible walk-ins is an operational default to avoid unnecessary scanning at the desk.

## 7. User Flows

### 7.1 Registration

```mermaid
flowchart TD
    A[Landing page] --> B[Select category and unit]
    B --> C{Degree category?}
    C -- Yes --> D[Enter name, course, college and phone]
    C -- No --> E[Enter name, class, school and phone]
    D --> F[Validate and save registration]
    E --> F
    F --> G{Save successful?}
    G -- No --> H[Show error and allow retry]
    H --> F
    G -- Yes --> I{Plus One, Plus Two or Degree?}
    I -- Yes --> J[Confirmation and QR download]
    I -- No --> K[Standard confirmation]
```

### 7.2 Attendance

```mermaid
flowchart TD
    A[Admin login] --> B[Attendance portal]
    B --> C{Attendance method}
    C -- QR --> D[Scan and validate QR token]
    C -- Manual --> E[Search and select participant]
    D --> F{Valid eligible registration?}
    F -- No --> G[Display error]
    F -- Yes --> H[Review participant details]
    E --> H
    H --> I{Already checked in?}
    I -- Yes --> J[Show existing attendance]
    I -- No --> K{Classes 8 to 10?}
    K -- Yes --> L[Ask whether student has a phone]
    K -- No --> R{Manual check-in for QR-eligible student?}
    R -- Yes --> S[Verify identity and record fallback reason]
    R -- No --> M[Confirm attendance]
    S --> M
    L --> M
    M --> N[Atomic server-side attendance write]
    N --> O{Write successful?}
    O -- No --> P[Display error and allow retry]
    O -- Yes --> Q[Show success and refresh analytics]
```

### 7.3 Event-Day Walk-in

```mermaid
flowchart TD
    A[Authorized administrator opens walk-in form] --> B[Search existing registrations]
    B --> C{Existing registration?}
    C -- Yes --> D[Open existing participant record]
    C -- No --> E[Select category and unit]
    E --> F[Enter and validate student details]
    F --> G[Save walk-in registration]
    G --> H[Show confirmation and eligible QR download]
    H --> I{Mark present now?}
    I -- No --> J[Keep registration pending check-in]
    I -- Yes --> K[Apply category-specific attendance rules]
    D --> K
    K --> L[Save attendance and refresh analytics]
```

### 7.4 Staff Account Provisioning

```mermaid
flowchart TD
    A[Super Admin signs in] --> B[Open staff management]
    B --> C[Enter unique username and initial password]
    C --> D[Server verifies Super Admin role]
    D --> E[Create authentication identity and staff profile]
    E --> F[Securely provide credentials to staff member]
    F --> G[Staff signs in and changes initial password]
    G --> H[Access operational admin features]
```

## 8. Technical Architecture

| Layer | Technology / Approach | Status |
| --- | --- | --- |
| Web application | Next.js with TypeScript | Proposed default |
| Styling | Tailwind CSS or equivalent responsive CSS | Proposed default |
| Database | Supabase PostgreSQL | Confirmed |
| Admin authentication | Supabase Auth | Proposed implementation using confirmed platform |
| Deployment | Vercel | Confirmed |
| QR generation | Server-side or trusted client rendering of a server-issued token | Proposed approach |
| QR scanning | Browser-based camera QR decoder | Proposed approach |
| Analytics | PostgreSQL queries / views via authorized server APIs | Proposed approach |

Use a single responsive web application with public and protected admin sections. The exact dependency versions and QR library should be selected and tested during implementation; no specific library version is mandated.

### 8.1 Suggested Server Operations

| Operation | Access | Purpose |
| --- | --- | --- |
| Get categories and active units | Public | Populate registration form. |
| Create registration | Public, validated and rate-limited | Save a student and issue QR token if eligible. |
| Read scoped confirmation | Registration-specific access | Display confirmation and eligible QR download. |
| Create walk-in registration | Super Admin or Staff; event date only | Save desk registration independently of public registration closure. |
| Create/list/manage staff accounts | Super Admin only | Provision staff credentials, reset passwords and manage active status. |
| Change own password | Authenticated account owner | Securely change personal credentials. |
| Search/list registrations | Admin | Retrieve authorized participant records. |
| Validate QR token | Admin | Retrieve matching participant and attendance status. |
| Mark attendance | Admin | Perform an atomic check-in and record the required phone response or manual fallback reason, as applicable. |
| Correct attendance | Admin | Proposed audited correction workflow. |
| Get analytics | Admin | Retrieve aggregate registration and attendance metrics. |
| Export CSV | Admin | Proposed filtered export. |

Public registration should use a controlled server endpoint rather than granting broad anonymous database read/write permissions. All privileged operations must validate the authenticated administrator and enforce business rules on the backend. Store server-only secrets in protected environment variables and never expose the Supabase service-role key to the browser.

### 8.2 Deployment Requirements

- Maintain source code and database migrations in version control.
- Seed all five categories, valid school class options and the 20 units.
- Configure Supabase Row Level Security (RLS), authorization policies and the single Super Admin account before deployment. Verify staff provisioning and denial of staff-management actions to Staff accounts.
- Configure environment variables separately for development, preview and production environments; use separate test data where possible.
- Deploy the application to Vercel over HTTPS so supported devices can grant browser camera access.
- Test the production registration, QR download, QR scanning, manual attendance, lost-QR fallback, walk-in registration, role enforcement and analytics flows before opening registration.
- Do not assume a particular subscription tier or hosting capacity; confirm expected peak registration/check-in traffic before launch.

## 9. Suggested Database Schema

All timestamps should use PostgreSQL `timestamptz` and be displayed in Asia/Kolkata for event operations.

### 9.1 `categories`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| id | text | Primary key; CAT-01 to CAT-05. |
| name | text | Required. |
| qr_eligible | boolean | True only for CAT-04 and CAT-05. |
| display_order | integer | Required. |

### 9.2 `class_options`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| id | uuid | Primary key. |
| category_id | text | Foreign key to categories; CAT-01 through CAT-04 only. |
| label | text | Required. |
| display_order | integer | Required. |

### 9.3 `units`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| id | uuid | Primary key. |
| name | text | Required, unique. |
| is_active | boolean | Default true. |

### 9.4 `registrations`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| id | uuid | Primary key. |
| registration_code | text | Required, unique, participant-facing identifier. |
| full_name | text | Required. |
| category_id | text | Foreign key to categories. |
| unit_id | uuid | Foreign key to units. |
| class_option_id | uuid, nullable | Required for CAT-01–04; null for CAT-05. |
| degree_course | text, nullable | Required for CAT-05; null for other categories. |
| institution_name | text | Required. |
| phone_number | text | Required, normalized; not globally unique. |
| qr_token | text, nullable | Unique opaque token for CAT-04 and CAT-05 only; protected from public queries. |
| idempotency_key | text | Unique submission identifier; used for safe retries. |
| registration_source | text | Required; `online` or `walk_in`. |
| created_by | uuid, nullable | Foreign key to `admin_users.user_id`; required for walk-ins, null for public submissions. |
| created_at | timestamptz | Required. |
| updated_at | timestamptz | Required. |

Enforce valid category/class combinations through a composite foreign key or equivalent database validation. Enforce mutually exclusive class/course fields and QR eligibility through appropriate database constraints or controlled transactional operations. A database record must not be committed with an incompatible category/class/course or token combination. Enforce the relationship between registration source and creator. Derive both fields on the server; public submissions cannot claim a walk-in source or administrator identity. For walk-in creation, enforce the event-day rule in the trusted server operation.

### 9.5 `attendance`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| registration_id | uuid | Primary key and foreign key to registrations; one current attendance record per participant. |
| status | text | `present` or `reversed`; a missing row means not checked in. |
| method | text | `qr` or `manual`. |
| phone_available | boolean, nullable | Required Yes/No for CAT-03; null for other categories. |
| checked_in_at | timestamptz | Server-generated attendance timestamp. |
| checked_in_by | uuid | Authorized admin user ID. |
| fallback_reason | text, nullable | Required when manual check-in is used for a QR-eligible participant, including direct walk-in check-in. |
| updated_at | timestamptz | Last modification timestamp. |

A check-in must validate the participant's category, method and phone availability in the same transaction as the attendance write. A unique primary key and atomic insert/update prevent concurrent duplicate attendance. A duplicate present-state check-in returns the existing result without overwriting it. If the proposed correction workflow is approved, reversed records may be checked in again through an authorized operation; retain previous history in the audit log.

### 9.6 `admin_users`

| Column | Type | Constraint / Description |
| --- | --- | --- |
| user_id | uuid | Primary key; references Supabase Auth user. |
| username | text | Required; unique after case normalization. |
| display_name | text, nullable | Optional staff display name. |
| role | text | Required; `super_admin` or `staff` only. |
| is_active | boolean | Controls administrative access. |
| must_change_password | boolean | First-login password change flag. |
| created_by | uuid, nullable | Super Admin ID for staff accounts; null for bootstrap account. |
| created_at | timestamptz | Server-generated timestamp. |

Use Supabase Auth to manage password credentials; no plaintext password or application-managed password hash belongs in this table. Enforce a unique partial index for the `super_admin` role and protect the bootstrap account from routine deletion, demotion or deactivation. Only the secure provisioning operation may create a Staff profile; users cannot edit role or active status. Retain inactive staff profiles for historical attribution.

### 9.7 `audit_log`

| Column | Type | Description |
| --- | --- | --- |
| id | uuid | Primary key. |
| actor_id | uuid | Admin performing the action. |
| registration_id | uuid, nullable | Affected participant, where applicable. |
| action | text | Staff creation, password reset, account status change, walk-in creation, check-in, reversal, correction or registration edit. |
| target_user_id | uuid, nullable | Affected staff account for account management actions. |
| details | jsonb | Minimum necessary change details and reason; exclude QR tokens and unnecessary personal data. |
| created_at | timestamptz | Server-generated timestamp. |

Security audit records for account-management actions and walk-in creation are required. General registration-edit and correction auditing applies if those proposed features are enabled. Never store passwords or raw QR tokens in audit records.

## 10. Business Rules

1. Category and unit selection precede student-detail entry.
2. All registrations require a name, valid category, valid unit, institution and contact phone number.
3. School categories require a category-specific class; degree requires free-text course details instead.
4. Only CAT-04 and CAT-05 receive downloadable QR codes.
5. No QR code is issued for an unsuccessful registration.
6. CAT-01, CAT-02 and CAT-03 use manual attendance; CAT-04 and CAT-05 use QR attendance by default, with authorized manual fallback if a QR code is lost or cannot be presented, or direct manual check-in at walk-in registration.
7. CAT-03 attendance requires an explicit phone availability answer at the desk.
8. Phone availability is not inferred from contact number or collected for other categories.
9. Only authenticated and authorized administrators can mark or correct attendance and access participant analytics.
10. Attendance is counted once per participant, regardless of repeated scans, retries or simultaneous admin actions.
11. Check-in times and admin identifiers are assigned by trusted backend logic.
12. Registration and attendance metrics must use consistent filters and count only currently present attendance records.
13. Registration closure and all category/attendance rules must be enforced on the backend.
14. Manual fallback must be auditable using the stored check-in method, reason, administrator ID and timestamp. If attendance corrections are approved, those operations must also be audited.

15. Walk-in creation is restricted to active administrators on the event date (Asia/Kolkata), independently of public registration availability.
16. Walk-in registration and attendance are distinct operations. Successful registration alone never marks attendance.
17. Online and walk-in registrations share category validation, QR eligibility and attendance rules; both contribute to overall analytics.
18. Exactly one Super Admin account exists; only that account may provision and manage Staff accounts.
19. Active Staff have full operational permissions except staff account management. No Staff user may create another account, change roles or elevate privileges.
20. Record the individual authenticated actor for walk-in creation, attendance and staff-management actions. Never accept actor IDs supplied by clients as authoritative.

## 11. Non-Functional Requirements

### Usability and Accessibility

- Mobile-first design with readable typography, touch-friendly controls and clear form progress.
- Accessible form labels, keyboard navigation, visible focus and sufficient contrast.
- Fast access to the scanner and manual search from the attendance portal.
- Clear success, duplicate, loading and failure states; do not rely on color alone.
- Avoid mandatory participant account creation.

### Reliability and Performance

- Optimize for mobile connections and expected concurrent registration desk usage.
- Prevent duplicate registrations caused by retries and duplicate attendance caused by concurrent scans.
- Do not show success until the server confirms a durable write.
- Test scanning on representative Android and iOS devices and common supported browsers.
- Provide a recovery procedure and secure backups; confirm the chosen hosting plan's backup capabilities.

### Security and Privacy

- HTTPS, server-side validation, appropriate rate limiting (including username/password login) and protected admin sessions.
- Use strong passwords, generic authentication errors and secure credential handoff. Verify staff role restrictions and inactive-account denial in both APIs and RLS; do not rely on hidden UI controls.
- Keep privileged account provisioning and credential-reset logic server-only. Audit account lifecycle actions without exposing secrets.
- Enable and test Supabase RLS; anonymous users must not be able to list, read or change participant or attendance records.
- Restrict QR validation and check-in to admins; do not log raw QR tokens in analytics or application logs.
- Restrict exports and protect any downloaded personal data.
- Collect only necessary participant details. Do not collect phone numbers beyond the registration contact requirement or device identifiers to measure phone availability.
- Publish an organizer-approved privacy notice and establish a guardian consent process where applicable before collecting children's data.
- Confirm the applicable privacy obligations, access policy, retention period and deletion procedure before launch.
- Use synthetic data for non-production testing where possible.

## 12. MVP Acceptance Criteria

| ID | Acceptance Criterion |
| --- | --- |
| AC-01 | Landing page shows the official event name, 20 December 2026, 2:00 PM IST, SNDP Hall, Chiyamveli, and organizer contact 8089920551. |
| AC-02 | Category and unit are requested before any personal-information fields. |
| AC-03 | Exactly the 20 approved units are available in alphabetical order at launch. |
| AC-04 | Each school category shows only its allowed class options. |
| AC-05 | Degree displays a required course text box instead of a class dropdown. |
| AC-06 | All categories require name, institution, contact number and appropriate class/course details. |
| AC-07 | Invalid selections and missing required fields are rejected by both client and server validation. |
| AC-08 | Each successful registration receives a unique registration code; retries do not duplicate it. |
| AC-09 | Plus One, Plus Two and degree students can download their unique QR code after successful registration. |
| AC-10 | Classes 1–4, 5–7 and 8–10 cannot obtain a QR code, including through direct API requests. |
| AC-11 | Valid QR scans resolve to the correct participant and allow authorized check-in. |
| AC-12 | Invalid, revoked and ineligible QR tokens cannot create attendance. |
| AC-13 | Admin can manually mark attendance for Classes 1–4, 5–7 and 8–10. |
| AC-14 | Manual check-in for Classes 8–10 requires an explicit Yes/No answer about whether the student physically has a phone at the conference. |
| AC-15 | Other categories are not asked the phone availability question; their field remains null. |
| AC-16 | Repeated scans, retries and concurrent check-ins create no duplicate attendance and preserve the original check-in timestamp. |
| AC-17 | Admin can view registration and attendance totals, rates, unit/category breakdowns and Classes 8–10 phone availability counts. |
| AC-18 | Analytics apply filters consistently and correctly handle zero registrations and reversed attendance. |
| AC-19 | Unauthorized users cannot access administrative routes, participant data, QR validation or attendance operations. |
| AC-20 | Public registration and admin check-in work on tested mobile devices and desktop browsers. |
| AC-21 | The production application is deployed on Vercel, connected to Supabase, with database constraints, RLS and seed data verified. |
| AC-22 | Admin can manually check in Plus One, Plus Two and degree students who lose their QR code, after verifying the existing participant record and recording a fallback reason. The check-in is counted once and does not ask about phone availability. |
| AC-23 | A QR scan after manual fallback (or a manual fallback after a QR check-in) returns the existing attendance without changing its original timestamp or inflating analytics. |
| AC-24 | If approved, attendance corrections require reasons, are audited and preserve accurate analytics. |
| AC-25 | Super Admin can create a Staff account with a unique username and initial password; duplicate usernames are rejected. |
| AC-26 | Both roles can sign in, manage operational registrations, perform attendance and view analytics. |
| AC-27 | Staff cannot list or manage staff accounts, create users, assign roles or access protected staff APIs, even through direct requests. |
| AC-28 | The system prevents creation of a second Super Admin and prevents public administrator self-registration. |
| AC-29 | Staff deactivation blocks subsequent protected operations, including with existing sessions, and preserves historical actor attribution. |
| AC-30 | On 20 December 2026 IST, both roles can register walk-ins even when public registration is closed; unauthorized and out-of-date requests are rejected. |
| AC-31 | Walk-in registration uses the same category, unit, class/course and contact validation and QR eligibility as online registration. |
| AC-32 | Walk-in registration records the source, creator and timestamp; successful registration alone does not mark attendance. |
| AC-33 | Walk-in Classes 8–10 check-in requires the phone availability response; QR-eligible walk-ins support QR or reason-recorded direct manual check-in. |
| AC-34 | Desk staff can find existing participants before walk-in creation; submission retries and repeated attendance do not create duplicate records. |
| AC-35 | Overall analytics include walk-ins and show separate online and walk-in registration and attendance counts. |
| AC-36 | Staff provisioning and walk-in creation are auditable without exposing credentials or raw QR tokens. |

## 13. Scope Boundaries

### Confirmed MVP Scope

- Public landing page with confirmed event details.
- Category-first and unit-first registration with five categories and 20 units.
- Category-specific class dropdowns and free-text degree course field.
- QR generation and download for Plus One, Plus Two and degree students.
- Protected admin portal with registration lookup, QR attendance, manual attendance and analytics.
- Phone availability recording during Classes 8–10 attendance, specifically physical possession at the conference.
- Authorized manual fallback for QR-eligible students who lose their QR code or cannot present it.
- Event-day walk-in registration and immediate optional check-in through the admin portal.
- Single Super Admin with username/password-based subordinate Staff account provisioning and operational access controls.
- Source-based analytics and required account/walk-in audit records.
- Supabase database and Vercel deployment.

### Proposed MVP Operational Features (Organizer Approval Required)

- Administrator registration edits, unit management and public registration opening/closing controls.
- Audited attendance corrections and undo.
- Filtered CSV exports and general operational audit features beyond the required staff-management and walk-in audit trail.
- PNG QR download format, Next.js/TypeScript application and suggested route structure.

### Out of Scope Unless Separately Approved

- Online payments, participant accounts and OTP authentication.
- Automated SMS, WhatsApp and email delivery of QR codes.
- Offline check-in synchronization, multi-event management and certificates.
- Career expo stall management or access control.
- Attendance tracking beyond the main event registration desk.

## 14. Open Decisions and Dependencies

| Decision | Required Input / Proposed Default |
| --- | --- |
| Registration period | Confirm public opening/closing times, any capacity limits and walk-in desk hours. Event-day walk-in registration is confirmed. |
| Event schedule | Start time is confirmed; further landing-page schedule details need approval if displayed. |
| Phone format | Proposed: Indian 10-digit contact numbers, accepting and normalizing the +91 prefix; confirm whether international numbers are needed. |
| QR recovery | Confirm whether students need a secure retrieval link after leaving the confirmation screen. No public lookup by phone number alone. |
| Admin access | Single Super Admin and Staff operational permissions are confirmed. Supply the initial Super Admin username securely at deployment; confirm staff roster and credential handoff procedure. |
| Attendance exceptions | Manual fallback and walk-in registration are confirmed. Attendance correction workflow remains pending. |
| Hosting and traffic | Confirm estimated participant volume, concurrent check-in desks, device availability, network reliability and plan capacity. |
| Branding | Supply approved logo, poster artwork, event description and UI language requirements. |
| Privacy | Approve notice, guardian consent process, data access and retention policy. |

### 14.1 Implementation Defaults Introduced in Version 4.0

- Walk-in creation is allowed on the event date in IST even when public registration is closed; the exact desk hours are not specified.
- Walk-in registration is saved separately from attendance, with an immediate optional check-in and a documented direct manual path for QR-eligible walk-ins.
- Staff account management is reserved to the Super Admin, including password resets and account deactivation/reactivation. All other enabled operational features are available to both roles.
- Unique case-insensitive usernames, first-login password changes, actor attribution and account lifecycle auditing are security defaults. No credentials are included in this document.

## 15. Definition of Done

The application is ready for launch when confirmed MVP functionality is implemented, all applicable acceptance criteria pass, production Supabase and Vercel environments are configured securely, the complete unit list is seeded, and the organizer has approved event details, branding, privacy procedures and registration desk operations. Proposed features are included only after organizer approval. Conduct an end-to-end rehearsal using sample registrations for all five categories, including valid and duplicate QR scans, manual check-in, lost-QR fallback, both Classes 8–10 phone responses, and reconciliation of analytics against attendance records. Also rehearse staff provisioning, username/password sign-in, blocked staff-management requests, staff deactivation, walk-in registration while public registration is closed, and all category-specific walk-in attendance flows.
