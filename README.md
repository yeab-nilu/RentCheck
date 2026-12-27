# RentCheck

Rental transparency platform for Ethiopia. Next.js (JavaScript) + Supabase.

## Where things are

```
database/      SQL files, run in order in the Supabase SQL Editor
  001_create_profiles_roles_and_onboarding.sql
  002_backfill_profiles_and_harden_onboarding.sql
  003_create_properties_and_photos.sql
  004_allow_browsing_published_properties.sql
  005_landlord_verification.sql
  006_image_similarity_screening.sql
  007_admin_dashboard_access.sql

src/app/       Pages: /login, /onboarding, /dashboard, /tenant/dashboard, /admin/dashboard, /my-properties, /properties
src/components/  Screens and form pieces, with their CSS next to them
  LoginFlow.js, PhoneNumberForm.js, OtpCodeForm.js, LoginForms.module.css
  OnboardingForm.js, RoleChoiceCard.js, OnboardingForm.module.css
  DashboardOverview.js (advertiser dashboard + role-based routing)
  dashboards/ (tenant dashboard, admin dashboard and shared shell)
src/hooks/     useRequireLogin.js  (sends logged-out visitors to /login)
src/lib/       Helper code with no screens
  supabaseClient.js         connection to Supabase
  ethiopianPhone.js         turns 0911... into +251911...
  validateOnboardingForm.js checks the onboarding form
  accountService.js         reads and saves the person's account
  advertiserTypes.js        owner / agent choices

tests/         One test file per helper, plus the database security tests
```

New feature = new components in `src/components`, new helpers in `src/lib`, a numbered SQL file in `database`, and a page in `src/app`.

## Run it
1. `npm install`
2. Supabase: enable Phone sign-in, add a test number such as `251911234567=123456`
3. Supabase SQL Editor: run the file in `database/`
4. Copy `.env.local.example` to `.env.local` and fill in your URL and publishable key
5. `npm run dev`, then open http://localhost:3000/login
6. `npm test` runs all checks


## Current implemented features

- Phone OTP registration and login
- Tenant / advertiser onboarding and account roles
- Advertiser property creation with 3–10 photos
- Advertiser's own property list
- Public property browsing with city, neighborhood, type, rent and bedroom filters
- Public property details with photo gallery
- Basic rent insight using the `price_insight()` database function
- Separate responsive tenant, advertiser and administrator dashboards with role-based routing
- Administrator overview counts for users, roles, listings, flagged properties and pending verifications
- Browser-generated 64-bit difference hashes for cross-listing image similarity screening
- Admin image similarity alert queue at `/admin/fraud`

## Database setup

Run all SQL files in `database/` in numerical order (001 through 007) in the Supabase SQL Editor. Migration 004 is required for public browsing and the rent comparison widget. Migration 007 grants administrators read access to the platform-wide profile and role data used by the admin dashboard.

## Landlord verification

Run migration `005_landlord_verification.sql` after migrations 001-004.
Advertisers can submit an identity document and ownership/authorization evidence at `/verification`.
Admins can review pending submissions at `/admin/verifications`. To grant admin access,
insert an `admin` row into `public.user_roles` for the intended user's UUID using the
Supabase SQL Editor. For example, after confirming the correct UUID in Authentication
-> Users, run:

```sql
insert into public.user_roles (user_id, role)
values ('PASTE-THE-USER-UUID-HERE', 'admin')
on conflict do nothing;
```

Never let users assign themselves the admin role.

Verification documents are stored in the private `verification-documents` bucket.
The review page generates short-lived signed links for authorized administrators.

## Environment variables

Copy `.env.local.example` to `.env.local`, then fill in the Project URL and publishable key from Supabase. Do not commit `.env.local` or expose a Supabase secret key in browser code.

## New public pages

- `/properties` — browse and filter active, available listings
- `/properties/[id]` — view an individual listing and available rent insight


## Image similarity screening

Migration `006_image_similarity_screening.sql` adds a 64-bit difference hash to each newly uploaded property photo. When a new photo is similar to a photo on another listing, both listings are marked `flagged` and can be reviewed by an administrator at `/admin/fraud`.

This is only an early-warning signal, not proof of fraud. Similar-looking images can be unrelated, and cropping, compression, overlays or other edits can evade a simple difference hash. Administrators must inspect the listings and evidence. Clearing an image flag returns the listing to `unverified`; it does not mark the landlord or property as verified.

Role-based dashboards are available at `/dashboard` (landlord/advertiser), `/tenant/dashboard` (tenant), and `/admin/dashboard` (administrator). Visiting `/dashboard` automatically routes administrator and tenant-only accounts to their respective dashboards. Users with both tenant and advertiser roles can switch to the tenant dashboard from the advertiser navigation. Admin dashboard statistics require migration `007_admin_dashboard_access.sql`.

## Phase 5 — Tenant reports and admin investigations

Run `database/008_tenant_reports_and_admin_investigation.sql` in Supabase SQL Editor **after migrations 001–007**. This creates:

- `property_reports` for tenant-submitted concerns and review status.
- `property_report_evidence` for private evidence file metadata.
- `property_report_activity` for a status/decision history.
- The private `report-evidence` Storage bucket (5 MB per file; JPEG, PNG, WebP, PDF).
- `submit_property_report(...)`, which verifies the signed-in user has the tenant role and validates the property/reason/details.
- `admin_review_property_report(...)`, which only admins can call to change status and save investigation notes.

### Tenant workflow

1. Sign in with an account that has the tenant role.
2. Open a property and select **Submit a report**, or visit `/tenant/reports` from the tenant dashboard.
3. Submit the property UUID, reason, explanation, and optionally up to three evidence files.
4. Track report status and any administrator update on the same page.

### Admin workflow

1. Sign in with an account that already has the admin role.
2. Open **Tenant reports** from `/admin/dashboard` or visit `/admin/reports`.
3. Filter reports, inspect the listing and private evidence links, write investigation notes, then mark the report under review, resolved, or rejected.

### Important security notes

- Do not add the Supabase service-role key to browser environment variables.
- The evidence bucket is private; the admin page creates short-lived signed links for review.
- The database blocks more than one open report from the same tenant for the same property. A new report can be submitted after the earlier one is closed.
- Reports are allegations, not automatic fraud findings. Admins must review evidence before taking action.
- The migration assumes the earlier `public.has_role(text)` helper and existing `properties` / `profiles` tables from migrations 001–007.


## Advertiser editing, availability, and signed-in browsing

Run `database/009_advertiser_edit_availability_and_authenticated_browsing.sql` after migrations 001–008. Advertisers can edit their own listing details and change availability between Available and Occupied. Occupied listings are hidden from property search and details. Users must sign in before browsing listings.


## Public property browsing update

Migration `010_public_property_browsing.sql` restores read-only property browsing for signed-out visitors. Only active and available listings and their photos are visible; occupied properties remain hidden. Advertiser editing and availability controls remain protected by the existing authenticated advertiser policies. The public Properties and property-details pages use the shared navy, neutral, and green visual palette.
