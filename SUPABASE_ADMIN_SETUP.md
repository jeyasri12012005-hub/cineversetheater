# CINEVERSE Admin Panel & Supabase Setup Guide

This guide configures Supabase Authentication, Database tables, Row-Level Security (RLS) policies, Atomic Seat Locking, and Poster Storage for the CINEVERSE Admin Panel (`/admin`).

## 1. Environment Variables
Create or update `.env` (never commit secrets or `service_role` keys to frontend files):

```env
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
```

> **Security Note:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables or frontend code. All authorization is enforced via Supabase Auth JWTs and PostgreSQL Row-Level Security.

---

## 2. Run Database & Storage SQL Schema
1. Open your **Supabase Dashboard -> SQL Editor**.
2. Paste and run the complete script from [`supabase/schema.sql`](./supabase/schema.sql).
3. This creates:
   - `public.admin_users` (authorized administrators whitelist + `is_cineverse_admin()` helper)
   - `public.movies` (with unique index preventing duplicate movie titles per language)
   - `public.shows` (with unique index preventing overlapping screen/date/time shows)
   - `public.show_seats` (seat availability state synchronized with bookings)
   - `public.bookings` & `public.payments` (with secure admin-only `SELECT`/`UPDATE` RLS policies)
   - `public.create_atomic_booking(...)` RPC using `FOR UPDATE` locking to prevent double-booking the same seat simultaneously
   - `Cineverse-theater-images` Storage bucket & admin upload policies
   - Initial seed movies matching the public website

---

## 3. Create Your First Authorized Administrator
1. Go to **Supabase Dashboard -> Authentication -> Users -> Add User** and create an email/password account (e.g. `admin@cineverse.in`).
2. Copy the newly created user's **UUID** (`id` column in `auth.users`).
3. Run the following SQL in the **SQL Editor**:

```sql
INSERT INTO public.admin_users (id, email, full_name, role)
VALUES (
  'PASTE_AUTH_USER_UUID_HERE',
  'admin@cineverse.in',
  'Cineverse Super Admin',
  'Super Admin'
)
ON CONFLICT (id) DO NOTHING;
```

---

## 4. Access the Admin Panel
Navigate to `/admin` in your browser and sign in with the administrator email and password you registered above.
