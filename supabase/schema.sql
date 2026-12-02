-- ============================================================================
-- CINEVERSE THEATER - SUPABASE DATABASE SCHEMA, RLS POLICIES & ATOMIC BOOKING RPC
-- Project: CINEVERSE THEATER (South Veli, Madurai - 625001)
-- ============================================================================
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- Note: Never expose your Supabase service_role key in frontend code!
-- ============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. AUTHORIZED ADMINISTRATORS TABLE
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Theater Administrator',
  role TEXT NOT NULL DEFAULT 'Super Admin' CHECK (role IN ('Super Admin', 'Manager')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Security-definer helper to verify if the current authenticated user is an admin
CREATE OR REPLACE FUNCTION public.is_cineverse_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE id = auth.uid()
  );
$$;

-- 3. MOVIES TABLE
CREATE TABLE IF NOT EXISTS public.movies (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('Tamil', 'English')),
  genre TEXT NOT NULL,
  duration TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOW SHOWING' CHECK (status IN ('NOW SHOWING', 'COMING SOON', 'BOOKING OPEN')),
  poster TEXT,
  certificate TEXT NOT NULL DEFAULT 'U/A',
  director TEXT NOT NULL DEFAULT '',
  cast_members TEXT[] NOT NULL DEFAULT '{}',
  synopsis TEXT NOT NULL DEFAULT '',
  rating NUMERIC(3,1) DEFAULT 4.5,
  release_date DATE,
  trailer_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate movie records with the same title and language
CREATE UNIQUE INDEX IF NOT EXISTS movies_unique_title_language_idx
  ON public.movies (LOWER(TRIM(title)), language);

-- 4. SHOWS SCHEDULE TABLE
CREATE TABLE IF NOT EXISTS public.shows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id TEXT NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  screen_id TEXT NOT NULL,
  screen_name TEXT NOT NULL,
  show_date DATE NOT NULL,
  period TEXT NOT NULL CHECK (period IN ('Morning', 'Afternoon', 'Evening', 'Night')),
  show_time TEXT NOT NULL,
  price_executive INTEGER NOT NULL DEFAULT 150,
  price_premium INTEGER NOT NULL DEFAULT 220,
  price_vip INTEGER NOT NULL DEFAULT 350,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent scheduling two shows on the same screen at the exact same date & time
CREATE UNIQUE INDEX IF NOT EXISTS shows_unique_screen_slot_idx
  ON public.shows (screen_id, show_date, show_time);

-- 5. BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref TEXT UNIQUE NOT NULL,
  show_id UUID REFERENCES public.shows(id) ON DELETE SET NULL,
  show_key TEXT NOT NULL,
  movie_id TEXT NOT NULL,
  movie_title TEXT NOT NULL,
  screen_id TEXT NOT NULL,
  screen_name TEXT NOT NULL,
  show_date TEXT NOT NULL,
  show_time TEXT NOT NULL,
  show_period TEXT NOT NULL,
  seats TEXT[] NOT NULL,
  ticket_count INTEGER NOT NULL CHECK (ticket_count > 0),
  customer_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  convenience_fee INTEGER NOT NULL,
  gst INTEGER NOT NULL,
  total_amount INTEGER NOT NULL,
  booking_status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (booking_status IN ('Confirmed', 'Pending', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. SEAT INVENTORY / LOCKS TABLE (Prevents simultaneous double booking)
CREATE TABLE IF NOT EXISTS public.show_seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_key TEXT NOT NULL, -- deterministic format: movieId__screenId__showDate__showTime
  seat_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'booked', 'blocked')),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (show_key, seat_id)
);

-- 7. PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id TEXT UNIQUE NOT NULL,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  booking_ref TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Box Office / Pending Verification',
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Paid', 'Pending', 'Failed')),
  provider TEXT NOT NULL DEFAULT 'Manual / Box Office',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. THEATER SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.theater_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  theater_name TEXT NOT NULL DEFAULT 'CINEVERSE',
  tagline TEXT NOT NULL DEFAULT 'THE WORLD OF CINEMA, BEYOND IMAGINATION',
  address TEXT NOT NULL DEFAULT 'South Veli, Madurai – 625001',
  phone TEXT NOT NULL DEFAULT '9751331659',
  email TEXT NOT NULL DEFAULT 'support@cineverse.in',
  convenience_fee_per_ticket INTEGER NOT NULL DEFAULT 25,
  gst_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.theater_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 9. ATOMIC BOOKING RPC (PREVENTS TWO CUSTOMERS BOOKING THE SAME SEAT)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_atomic_booking(
  p_booking_ref TEXT,
  p_show_id UUID,
  p_show_key TEXT,
  p_movie_id TEXT,
  p_movie_title TEXT,
  p_screen_id TEXT,
  p_screen_name TEXT,
  p_show_date TEXT,
  p_show_time TEXT,
  p_show_period TEXT,
  p_seats TEXT[],
  p_customer_name TEXT,
  p_phone_number TEXT,
  p_subtotal INTEGER,
  p_convenience_fee INTEGER,
  p_gst INTEGER,
  p_total_amount INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seat TEXT;
  v_existing_status TEXT;
  v_booking_id UUID;
  v_tx_id TEXT;
BEGIN
  -- Prevent duplicate booking reference
  IF EXISTS (SELECT 1 FROM public.bookings WHERE booking_ref = p_booking_ref) THEN
    RAISE EXCEPTION 'Duplicate booking reference: %', p_booking_ref;
  END IF;

  -- Lock & validate every requested seat atomically inside this transaction
  FOREACH v_seat IN ARRAY p_seats LOOP
    SELECT status INTO v_existing_status
    FROM public.show_seats
    WHERE show_key = p_show_key AND seat_id = v_seat
    FOR UPDATE;

    IF FOUND AND v_existing_status IN ('booked', 'blocked') THEN
      RAISE EXCEPTION 'Seat % is already % for this show. Please choose another seat.', v_seat, v_existing_status;
    END IF;
  END LOOP;

  -- Insert booking record
  INSERT INTO public.bookings (
    booking_ref, show_id, show_key, movie_id, movie_title,
    screen_id, screen_name, show_date, show_time, show_period,
    seats, ticket_count, customer_name, phone_number,
    subtotal, convenience_fee, gst, total_amount, booking_status
  )
  VALUES (
    p_booking_ref, p_show_id, p_show_key, p_movie_id, p_movie_title,
    p_screen_id, p_screen_name, p_show_date, p_show_time, p_show_period,
    p_seats, array_length(p_seats, 1), p_customer_name, p_phone_number,
    p_subtotal, p_convenience_fee, p_gst, p_total_amount, 'Confirmed'
  )
  RETURNING id INTO v_booking_id;

  -- Mark all seats as booked atomically
  FOREACH v_seat IN ARRAY p_seats LOOP
    INSERT INTO public.show_seats (show_key, seat_id, status, booking_id, updated_at)
    VALUES (p_show_key, v_seat, 'booked', v_booking_id, NOW())
    ON CONFLICT (show_key, seat_id)
    DO UPDATE SET
      status = 'booked',
      booking_id = v_booking_id,
      updated_at = NOW();
  END LOOP;

  -- Create initial Demo Payment confirmation record
  v_tx_id := 'TXN-' || UPPER(SUBSTRING(REPLACE(v_booking_id::TEXT, '-', '') FROM 1 FOR 10));
  INSERT INTO public.payments (
    transaction_id, booking_id, booking_ref, customer_name, phone_number,
    amount, payment_method, payment_status, provider
  )
  VALUES (
    v_tx_id, v_booking_id, p_booking_ref, p_customer_name, p_phone_number,
    p_total_amount, 'Demo Payment (Simulated)', 'Paid', 'Demo Payment'
  );

  RETURN jsonb_build_object(
    'booking_id', v_booking_id,
    'booking_ref', p_booking_ref,
    'transaction_id', v_tx_id,
    'status', 'Confirmed'
  );
END;
$$;

-- ============================================================================
-- 10. ENABLE ROW LEVEL SECURITY (RLS) & POLICIES
-- ============================================================================
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.show_seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.theater_settings ENABLE ROW LEVEL SECURITY;

-- admin_users policies: only admins can read their own or admin roster
DROP POLICY IF EXISTS "Admins can view admin_users" ON public.admin_users;
CREATE POLICY "Admins can view admin_users"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_cineverse_admin());

-- movies policies: public read, admin write
DROP POLICY IF EXISTS "Public read movies" ON public.movies;
CREATE POLICY "Public read movies"
  ON public.movies FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage movies" ON public.movies;
CREATE POLICY "Admins manage movies"
  ON public.movies FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- shows policies: public read active shows, admin write
DROP POLICY IF EXISTS "Public read shows" ON public.shows;
CREATE POLICY "Public read shows"
  ON public.shows FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage shows" ON public.shows;
CREATE POLICY "Admins manage shows"
  ON public.shows FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- show_seats policies: public read availability, admin write (bookings write via SECURITY DEFINER RPC)
DROP POLICY IF EXISTS "Public read show_seats" ON public.show_seats;
CREATE POLICY "Public read show_seats"
  ON public.show_seats FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage show_seats" ON public.show_seats;
CREATE POLICY "Admins manage show_seats"
  ON public.show_seats FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- bookings policies: admin only read/manage (public creates atomically via RPC)
DROP POLICY IF EXISTS "Admins manage bookings" ON public.bookings;
CREATE POLICY "Admins manage bookings"
  ON public.bookings FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- payments policies: admin only read/manage
DROP POLICY IF EXISTS "Admins manage payments" ON public.payments;
CREATE POLICY "Admins manage payments"
  ON public.payments FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- theater_settings policies: public read, admin update
DROP POLICY IF EXISTS "Public read theater_settings" ON public.theater_settings;
CREATE POLICY "Public read theater_settings"
  ON public.theater_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins update theater_settings" ON public.theater_settings;
CREATE POLICY "Admins update theater_settings"
  ON public.theater_settings FOR ALL
  TO authenticated
  USING (public.is_cineverse_admin())
  WITH CHECK (public.is_cineverse_admin());

-- Grant execute on atomic booking RPC to public clients
GRANT EXECUTE ON FUNCTION public.create_atomic_booking TO anon, authenticated;

-- ============================================================================
-- 11. STORAGE BUCKET & POLICIES FOR MOVIE POSTERS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('Cineverse-theater-images', 'Cineverse-theater-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read Cineverse images" ON storage.objects;
CREATE POLICY "Public read Cineverse images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'Cineverse-theater-images');

DROP POLICY IF EXISTS "Admins upload Cineverse images" ON storage.objects;
CREATE POLICY "Admins upload Cineverse images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'Cineverse-theater-images' AND public.is_cineverse_admin());

DROP POLICY IF EXISTS "Admins update Cineverse images" ON storage.objects;
CREATE POLICY "Admins update Cineverse images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'Cineverse-theater-images' AND public.is_cineverse_admin());

DROP POLICY IF EXISTS "Admins delete Cineverse images" ON storage.objects;
CREATE POLICY "Admins delete Cineverse images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'Cineverse-theater-images' AND public.is_cineverse_admin());

-- ============================================================================
-- 12. SEED INITIAL MOVIES (MATCHING EXISTING WEBSITE)
-- ============================================================================
INSERT INTO public.movies (id, title, language, genre, duration, status, poster, certificate, director, cast_members, synopsis, rating)
VALUES
  (
    'jailer-2', 'Jailer 2', 'Tamil', 'Action / Crime Thriller', '2h 40m', 'NOW SHOWING',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/now%20showing%20movie%20img/Jailer2.jpeg',
    'U/A', 'Nelson Dilipkumar', ARRAY['Rajinikanth', 'Ramya Krishnan', 'Vinayakan', 'Yogi Babu'],
    'Tiger Muthuvel Pandian returns for another high-stakes action mission to dismantle a dangerous international criminal syndicate.', 4.9
  ),
  (
    'mookuthi-amman-2', 'Mookuthi Amman 2', 'Tamil', 'Devotional Fantasy / Comedy', '2h 20m', 'NOW SHOWING',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/now%20showing%20movie%20img/Mookuthi%20amman2.jpeg',
    'U', 'Sundar C', ARRAY['Nayanthara', 'Regina Cassandra', 'Duniya Vijay', 'Urvashi'],
    'The benevolent goddess descending into mortals’ lives returns to battle dark, mythical otherworldly forces threatening balance across heaven and earth.', 4.6
  ),
  (
    'scene', 'Scene', 'Tamil', 'Action Comedy / Crime Thriller', '2h 29m', 'NOW SHOWING',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/now%20showing%20movie%20img/Scene%20mov.jpeg',
    'U/A 16+', 'Jithu Madhavan', ARRAY['Suriya', 'Nazriya Nazim', 'Naslen', 'Anandaraj', 'Lal', 'John Vijay', 'Raj Priyan'],
    'Inbaraj, a police officer, is forced to reopen an unfinished case and solve it with a chaotic team. Their investigation leads to unexpected twists, suspense and action.', 4.8
  ),
  (
    'ramayanam', 'Ramayanam', 'Tamil', 'Epic Mythological Drama', '3h 05m', 'BOOKING OPEN',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/now%20showing%20movie%20img/Ramayana%20mov.jpeg',
    'U', 'Nitesh Tiwari', ARRAY['Ranbir Kapoor', 'Sai Pallavi', 'Yash', 'Sunny Deol'],
    'The timeless Sanskrit epic comes to life with transcendent visual grandiosity, world-class practical production, and monumental orchestral scores by Hans Zimmer and A.R. Rahman.', 4.9
  ),
  (
    'avengers-doomsday', 'Avengers: Doomsday', 'English', 'Sci-Fi / Superhero Action', '2h 55m', 'COMING SOON',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/coming%20soon%20movie%20img/Avengers%20doomsday.jpeg',
    'U/A', 'The Russo Brothers', ARRAY['Robert Downey Jr.', 'Chris Hemsworth', 'Benedict Cumberbatch', 'Tom Holland'],
    'Earths mightiest heroes face their most devastating existential threat yet as a new multiversal menace rises to challenge reality.', 5.0
  ),
  (
    'om', 'OM', 'Tamil', 'Action / Thriller', '2h 20m', 'COMING SOON',
    'https://msagdwggbnuysrbwngoc.supabase.co/storage/v1/object/public/Cineverse-theater-images/coming%20soon%20movie%20img/OM%20movie.jpeg',
    'U/A', 'Director Name', ARRAY['Lead Actor', 'Lead Actress'],
    'An intense action thriller where an ordinary man uncovers a deep-rooted conspiracy and fights back for justice.', 4.5
  )
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 13. AUTHORIZE EXISTING SUPABASE AUTH ADMIN USERS & RELOAD SCHEMA CACHE
-- ============================================================================
INSERT INTO public.admin_users (id, email, full_name, role)
SELECT
  id,
  email,
  INITCAP(SPLIT_PART(email, '@', 1)),
  'Super Admin'
FROM auth.users
WHERE LOWER(email) IN ('anushiya@cineverse.com', 'admin@cineverse.com')
ON CONFLICT (id) DO NOTHING;

-- Refresh PostgREST API schema cache immediately
NOTIFY pgrst, 'reload schema';
