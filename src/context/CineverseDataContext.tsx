import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Movie,
  ShowSchedule,
  BookingDetails,
  PaymentRecord,
  SeatOverride,
  BookingStatus,
  PaymentStatus
} from '../types';
import { MOVIES, THEATRE_SCREENS, SHOW_TIMES, SEAT_PRICES } from '../data/movies';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  getLocalTodayIso,
  getLocalTomorrowIso,
  isShowExpired,
  filterUpcomingShows
} from '../utils/dateTimeFilter';

const STORAGE_KEYS = {
  MOVIES: 'cineverse_movies_v1',
  SHOWS: 'cineverse_shows_v1',
  BOOKINGS: 'cineverse_bookings',
  PAYMENTS: 'cineverse_payments_v1',
  SEAT_OVERRIDES: 'cineverse_seat_overrides_v1',
  SETTINGS: 'cineverse_theater_settings_v1'
};

export interface TheaterSettings {
  theaterName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  convenienceFeePerTicket: number;
  gstRatePercent: number;
}

const DEFAULT_SETTINGS: TheaterSettings = {
  theaterName: 'CINEVERSE',
  tagline: 'THE WORLD OF CINEMA, BEYOND IMAGINATION',
  address: 'South Veli, Madurai – 625001',
  phone: '9751331659',
  email: 'support@cineverse.in',
  convenienceFeePerTicket: 25,
  gstRatePercent: 18
};

// Seeded booked seats matching original BookingPage.tsx
export const BASE_BOOKED_SEEDS: Record<string, string[]> = {
  'screen-1': ['B4', 'B5', 'C3', 'D6', 'D7', 'E5', 'E6', 'E7', 'F8', 'H3', 'H4', 'J5'],
  'screen-2': ['A2', 'C6', 'C7', 'D4', 'D5', 'E8', 'F3', 'F4', 'H2', 'J3', 'J4'],
  'screen-3': ['A1', 'B2', 'D5', 'E4', 'E5', 'H4', 'H5', 'J2']
};

export function buildShowKey(movieId: string, screenId: string, showDate: string, showTime: string): string {
  return `${movieId}__${screenId}__${showDate}__${showTime}`;
}

function getInitialShows(): ShowSchedule[] {
  const now = new Date();
  const todayIso = getLocalTodayIso(now);
  const tomorrowIso = getLocalTomorrowIso(now);

  const rawDefaults: ShowSchedule[] = [
    {
      id: 'default-show-1',
      movieId: 'jailer-2',
      movieTitle: 'Jailer 2',
      screenId: THEATRE_SCREENS[0].id,
      screenName: THEATRE_SCREENS[0].name,
      showDate: isShowExpired(todayIso, SHOW_TIMES[2].time, now) ? tomorrowIso : todayIso,
      period: SHOW_TIMES[2].period,
      showTime: SHOW_TIMES[2].time,
      priceExecutive: SEAT_PRICES.Executive,
      pricePremium: SEAT_PRICES.Premium,
      priceVip: SEAT_PRICES['VIP Recliner'],
      isActive: true
    },
    {
      id: 'default-show-2',
      movieId: 'scene',
      movieTitle: 'Scene',
      screenId: THEATRE_SCREENS[1].id,
      screenName: THEATRE_SCREENS[1].name,
      showDate: isShowExpired(todayIso, SHOW_TIMES[1].time, now) ? tomorrowIso : todayIso,
      period: SHOW_TIMES[1].period,
      showTime: SHOW_TIMES[1].time,
      priceExecutive: SEAT_PRICES.Executive,
      pricePremium: SEAT_PRICES.Premium,
      priceVip: SEAT_PRICES['VIP Recliner'],
      isActive: true
    },
    {
      id: 'default-show-3',
      movieId: 'ramayanam',
      movieTitle: 'Ramayanam',
      screenId: THEATRE_SCREENS[0].id,
      screenName: THEATRE_SCREENS[0].name,
      showDate: isShowExpired(todayIso, SHOW_TIMES[3].time, now) ? tomorrowIso : todayIso,
      period: SHOW_TIMES[3].period,
      showTime: SHOW_TIMES[3].time,
      priceExecutive: SEAT_PRICES.Executive,
      pricePremium: SEAT_PRICES.Premium,
      priceVip: SEAT_PRICES['VIP Recliner'],
      isActive: true
    }
  ];

  return filterUpcomingShows(rawDefaults, now);
}

interface CineverseDataContextValue {
  movies: Movie[];
  shows: ShowSchedule[];
  bookings: BookingDetails[];
  payments: PaymentRecord[];
  seatOverrides: SeatOverride[];
  settings: TheaterSettings;
  isLoadingData: boolean;
  supabaseStatus: 'connected' | 'not_configured' | 'schema_missing';
  refreshAllData: () => Promise<void>;

  // Movie CRUD
  addMovie: (movie: Omit<Movie, 'id'> & { id?: string }) => Promise<{ ok: boolean; error?: string; movie?: Movie }>;
  updateMovie: (movie: Movie) => Promise<{ ok: boolean; error?: string }>;
  deleteMovie: (movieId: string) => Promise<{ ok: boolean; error?: string }>;
  uploadPosterFile: (file: File) => Promise<{ url?: string; error?: string }>;

  // Show CRUD
  addShow: (show: Omit<ShowSchedule, 'id'>) => Promise<{ ok: boolean; error?: string }>;
  updateShow: (show: ShowSchedule) => Promise<{ ok: boolean; error?: string }>;
  deleteShow: (showId: string) => Promise<{ ok: boolean; error?: string }>;

  // Seat Management
  getSeatStatusForShow: (
    movieId: string,
    screenId: string,
    showDate: string,
    showTime: string
  ) => Record<string, 'available' | 'booked' | 'blocked'>;
  updateSeatsStatus: (
    movieId: string,
    screenId: string,
    showDate: string,
    showTime: string,
    seatIds: string[],
    status: 'available' | 'booked' | 'blocked'
  ) => Promise<{ ok: boolean; error?: string }>;

  // Booking & Payments
  createBooking: (booking: BookingDetails, showId?: string) => Promise<{ ok: boolean; error?: string; booking?: BookingDetails }>;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<{ ok: boolean; error?: string }>;
  updatePaymentStatus: (paymentId: string, status: PaymentStatus, method?: string) => Promise<{ ok: boolean; error?: string }>;
  updateSettings: (next: TheaterSettings) => Promise<{ ok: boolean; error?: string }>;
}

const CineverseDataContext = createContext<CineverseDataContextValue | null>(null);

export const CineverseDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [movies, setMovies] = useState<Movie[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MOVIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return MOVIES;
  });

  const [shows, setShows] = useState<ShowSchedule[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SHOWS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return filterUpcomingShows(parsed);
      }
    } catch {
      // ignore
    }
    return getInitialShows();
  });

  const [bookings, setBookings] = useState<BookingDetails[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOOKINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [payments, setPayments] = useState<PaymentRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PAYMENTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [seatOverrides, setSeatOverrides] = useState<SeatOverride[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SEAT_OVERRIDES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [settings, setSettings] = useState<TheaterSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [supabaseStatus, setSupabaseStatus] = useState<'connected' | 'not_configured' | 'schema_missing'>(
    isSupabaseConfigured ? 'connected' : 'not_configured'
  );

  const persistLocal = useCallback((key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    if (!supabase) {
      setSupabaseStatus('not_configured');
      return;
    }

    setIsLoadingData(true);
    try {
      const todayIso = getLocalTodayIso();
      const [moviesRes, showsRes, seatsRes, settingsRes] = await Promise.all([
        supabase.from('movies').select('*').order('created_at', { ascending: true }),
        supabase
          .from('shows')
          .select('*')
          .gte('show_date', todayIso)
          .order('show_date', { ascending: true }),
        supabase.from('show_seats').select('*'),
        supabase.from('theater_settings').select('*').eq('id', 1).maybeSingle()
      ]);

      if (
        moviesRes.error &&
        (moviesRes.error.code === '42P01' ||
          moviesRes.error.code === 'PGRST205' ||
          moviesRes.error.message.toLowerCase().includes('schema cache') ||
          moviesRes.error.message.toLowerCase().includes('does not exist'))
      ) {
        setSupabaseStatus('schema_missing');
        setIsLoadingData(false);
        return;
      }

      setSupabaseStatus('connected');

      if (!moviesRes.error && moviesRes.data && moviesRes.data.length > 0) {
        const mappedMovies: Movie[] = moviesRes.data.map((row: any) => ({
          id: row.id,
          title: row.title,
          language: row.language,
          genre: row.genre,
          duration: row.duration,
          status: row.status,
          poster: row.poster,
          certificate: row.certificate,
          director: row.director,
          cast: Array.isArray(row.cast_members) ? row.cast_members : [],
          synopsis: row.synopsis,
          rating: row.rating ? Number(row.rating) : undefined,
          releaseDate: row.release_date || undefined,
          trailerUrl: row.trailer_url || undefined
        }));
        setMovies(mappedMovies);
        persistLocal(STORAGE_KEYS.MOVIES, mappedMovies);
      }

      if (!showsRes.error && showsRes.data) {
        const mappedShows: ShowSchedule[] = filterUpcomingShows(
          showsRes.data.map((row: any) => ({
            id: row.id,
            movieId: row.movie_id,
            screenId: row.screen_id,
            screenName: row.screen_name,
            showDate: row.show_date,
            period: row.period,
            showTime: row.show_time,
            priceExecutive: row.price_executive,
            pricePremium: row.price_premium,
            priceVip: row.price_vip,
            isActive: row.is_active,
            createdAt: row.created_at
          }))
        );
        setShows(mappedShows);
        persistLocal(STORAGE_KEYS.SHOWS, mappedShows);
      }

      if (!seatsRes.error && seatsRes.data) {
        const mappedSeats: SeatOverride[] = seatsRes.data.map((row: any) => ({
          showKey: row.show_key,
          seatId: row.seat_id,
          status: row.status,
          bookingId: row.booking_id
        }));
        setSeatOverrides(mappedSeats);
        persistLocal(STORAGE_KEYS.SEAT_OVERRIDES, mappedSeats);
      }

      if (!settingsRes.error && settingsRes.data) {
        const s = settingsRes.data;
        const mappedSettings: TheaterSettings = {
          theaterName: s.theater_name,
          tagline: s.tagline,
          address: s.address,
          phone: s.phone,
          email: s.email,
          convenienceFeePerTicket: s.convenience_fee_per_ticket,
          gstRatePercent: Number(s.gst_rate_percent)
        };
        setSettings(mappedSettings);
        persistLocal(STORAGE_KEYS.SETTINGS, mappedSettings);
      }

      // Admin-only tables (bookings, payments) — only succeed if authenticated as admin
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        const [bookingsRes, paymentsRes] = await Promise.all([
          supabase.from('bookings').select('*').order('created_at', { ascending: false }),
          supabase.from('payments').select('*').order('created_at', { ascending: false })
        ]);

        if (!bookingsRes.error && bookingsRes.data) {
          const mappedBookings: BookingDetails[] = bookingsRes.data.map((b: any) => ({
            bookingId: b.booking_ref,
            showId: b.show_id || undefined,
            movie: {
              id: b.movie_id,
              title: b.movie_title,
              language: 'Tamil',
              genre: '',
              duration: '',
              status: 'NOW SHOWING',
              poster: null,
              certificate: 'U/A',
              director: '',
              cast: [],
              synopsis: ''
            },
            date: b.show_date,
            showTime: { id: 'custom', period: b.show_period, time: b.show_time },
            screen: { id: b.screen_id, name: b.screen_name, tech: '', format: '', sound: '' },
            seats: Array.isArray(b.seats) ? b.seats : [],
            seatTierBreakdown: [],
            customerName: b.customer_name,
            mobileNumber: b.phone_number,
            ticketCount: b.ticket_count,
            subtotal: b.subtotal,
            convenienceFee: b.convenience_fee,
            gst: b.gst,
            totalAmount: b.total_amount,
            bookingTimestamp: new Date(b.created_at).toLocaleString(),
            bookingStatus: b.booking_status
          }));
          setBookings(mappedBookings);
        }

        if (!paymentsRes.error && paymentsRes.data) {
          const mappedPayments: PaymentRecord[] = paymentsRes.data.map((p: any) => ({
            id: p.id,
            transactionId: p.transaction_id,
            bookingId: p.booking_ref,
            customerName: p.customer_name,
            phoneNumber: p.phone_number,
            amount: p.amount,
            paymentMethod: p.payment_method,
            paymentStatus: p.payment_status,
            provider: p.provider,
            createdAt: new Date(p.created_at).toLocaleString()
          }));
          setPayments(mappedPayments);
        }
      }
    } catch {
      // keep existing state cleanly
    } finally {
      setIsLoadingData(false);
    }
  }, [persistLocal]);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  // Cross-tab synchronization via storage events
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        if (e.key === STORAGE_KEYS.MOVIES) setMovies(JSON.parse(e.newValue));
        if (e.key === STORAGE_KEYS.SHOWS) setShows(filterUpcomingShows(JSON.parse(e.newValue)));
        if (e.key === STORAGE_KEYS.BOOKINGS) setBookings(JSON.parse(e.newValue));
        if (e.key === STORAGE_KEYS.PAYMENTS) setPayments(JSON.parse(e.newValue));
        if (e.key === STORAGE_KEYS.SEAT_OVERRIDES) setSeatOverrides(JSON.parse(e.newValue));
        if (e.key === STORAGE_KEYS.SETTINGS) setSettings(JSON.parse(e.newValue));
      } catch {
        // ignore parse errors
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Movie CRUD
  const addMovie = async (
    movieInput: Omit<Movie, 'id'> & { id?: string }
  ): Promise<{ ok: boolean; error?: string; movie?: Movie }> => {
    const normalizedTitle = movieInput.title.trim().toLowerCase();
    const duplicate = movies.find(
      (m) => m.title.trim().toLowerCase() === normalizedTitle && m.language === movieInput.language
    );
    if (duplicate) {
      return {
        ok: false,
        error: `A ${movieInput.language} movie titled "${movieInput.title.trim()}" already exists.`
      };
    }

    const generatedSlug =
      movieInput.id ||
      `${movieInput.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const newMovie: Movie = {
      ...movieInput,
      id: generatedSlug,
      title: movieInput.title.trim()
    };

    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase.from('movies').insert({
        id: newMovie.id,
        title: newMovie.title,
        language: newMovie.language,
        genre: newMovie.genre,
        duration: newMovie.duration,
        status: newMovie.status,
        poster: newMovie.poster,
        certificate: newMovie.certificate,
        director: newMovie.director,
        cast_members: newMovie.cast,
        synopsis: newMovie.synopsis,
        rating: newMovie.rating ?? 4.5,
        release_date: newMovie.releaseDate || null,
        trailer_url: newMovie.trailerUrl || null
      });
      if (error) {
        return { ok: false, error: error.message };
      }
    }

    const next = [...movies, newMovie];
    setMovies(next);
    persistLocal(STORAGE_KEYS.MOVIES, next);
    return { ok: true, movie: newMovie };
  };

  const updateMovie = async (movie: Movie): Promise<{ ok: boolean; error?: string }> => {
    const normalizedTitle = movie.title.trim().toLowerCase();
    const duplicate = movies.find(
      (m) => m.id !== movie.id && m.title.trim().toLowerCase() === normalizedTitle && m.language === movie.language
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Another ${movie.language} movie titled "${movie.title.trim()}" already exists.`
      };
    }

    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase
        .from('movies')
        .update({
          title: movie.title.trim(),
          language: movie.language,
          genre: movie.genre,
          duration: movie.duration,
          status: movie.status,
          poster: movie.poster,
          certificate: movie.certificate,
          director: movie.director,
          cast_members: movie.cast,
          synopsis: movie.synopsis,
          rating: movie.rating ?? 4.5,
          release_date: movie.releaseDate || null,
          trailer_url: movie.trailerUrl || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', movie.id);
      if (error) return { ok: false, error: error.message };
    }

    const next = movies.map((m) => (m.id === movie.id ? { ...movie, title: movie.title.trim() } : m));
    setMovies(next);
    persistLocal(STORAGE_KEYS.MOVIES, next);
    return { ok: true };
  };

  const deleteMovie = async (movieId: string): Promise<{ ok: boolean; error?: string }> => {
    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase.from('movies').delete().eq('id', movieId);
      if (error) return { ok: false, error: error.message };
    }

    const next = movies.filter((m) => m.id !== movieId);
    setMovies(next);
    persistLocal(STORAGE_KEYS.MOVIES, next);

    const nextShows = shows.filter((s) => s.movieId !== movieId);
    setShows(nextShows);
    persistLocal(STORAGE_KEYS.SHOWS, nextShows);
    return { ok: true };
  };

  const uploadPosterFile = async (file: File): Promise<{ url?: string; error?: string }> => {
    if (!supabase || supabaseStatus !== 'connected') {
      // Fallback: convert small image to Data URL for offline preview
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ url: String(reader.result) });
        reader.onerror = () => resolve({ error: 'Failed to read image file.' });
        reader.readAsDataURL(file);
      });
    }

    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `movie-posters/${Date.now()}_${cleanName}`;
    const { error: uploadError } = await supabase.storage
      .from('Cineverse-theater-images')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      return { error: uploadError.message };
    }

    const { data } = supabase.storage.from('Cineverse-theater-images').getPublicUrl(filePath);
    return { url: data.publicUrl };
  };

  // Show CRUD
  const addShow = async (showInput: Omit<ShowSchedule, 'id'>): Promise<{ ok: boolean; error?: string }> => {
    if (isShowExpired(showInput.showDate, showInput.showTime)) {
      return {
        ok: false,
        error: 'Cannot schedule a show on a past date or an already-passed showtime.'
      };
    }

    const conflict = shows.find(
      (s) =>
        s.screenId === showInput.screenId &&
        s.showDate === showInput.showDate &&
        s.showTime === showInput.showTime
    );
    if (conflict) {
      return {
        ok: false,
        error: `${showInput.screenName} already has a show scheduled on ${showInput.showDate} at ${showInput.showTime}.`
      };
    }

    let createdShow: ShowSchedule = {
      ...showInput,
      id: `show-${Date.now()}`
    };

    if (supabase && supabaseStatus === 'connected') {
      const { data, error } = await supabase
        .from('shows')
        .insert({
          movie_id: showInput.movieId,
          screen_id: showInput.screenId,
          screen_name: showInput.screenName,
          show_date: showInput.showDate,
          period: showInput.period,
          show_time: showInput.showTime,
          price_executive: showInput.priceExecutive,
          price_premium: showInput.pricePremium,
          price_vip: showInput.priceVip,
          is_active: showInput.isActive
        })
        .select()
        .single();

      if (error) return { ok: false, error: error.message };
      if (data) {
        createdShow = { ...createdShow, id: data.id, createdAt: data.created_at };
      }
    }

    const next = [...shows, createdShow];
    setShows(next);
    persistLocal(STORAGE_KEYS.SHOWS, next);
    return { ok: true };
  };

  const updateShow = async (show: ShowSchedule): Promise<{ ok: boolean; error?: string }> => {
    if (isShowExpired(show.showDate, show.showTime)) {
      return {
        ok: false,
        error: 'Cannot set a show to a past date or an already-passed showtime.'
      };
    }

    const conflict = shows.find(
      (s) =>
        s.id !== show.id &&
        s.screenId === show.screenId &&
        s.showDate === show.showDate &&
        s.showTime === show.showTime
    );
    if (conflict) {
      return {
        ok: false,
        error: `${show.screenName} already has another show at ${show.showTime} on ${show.showDate}.`
      };
    }

    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase
        .from('shows')
        .update({
          movie_id: show.movieId,
          screen_id: show.screenId,
          screen_name: show.screenName,
          show_date: show.showDate,
          period: show.period,
          show_time: show.showTime,
          price_executive: show.priceExecutive,
          price_premium: show.pricePremium,
          price_vip: show.priceVip,
          is_active: show.isActive
        })
        .eq('id', show.id);
      if (error) return { ok: false, error: error.message };
    }

    const next = shows.map((s) => (s.id === show.id ? show : s));
    setShows(next);
    persistLocal(STORAGE_KEYS.SHOWS, next);
    return { ok: true };
  };

  const deleteShow = async (showId: string): Promise<{ ok: boolean; error?: string }> => {
    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase.from('shows').delete().eq('id', showId);
      if (error) return { ok: false, error: error.message };
    }

    const next = shows.filter((s) => s.id !== showId);
    setShows(next);
    persistLocal(STORAGE_KEYS.SHOWS, next);
    return { ok: true };
  };

  // Seat Status computation
  const getSeatStatusForShow = useCallback(
    (movieId: string, screenId: string, showDate: string, showTime: string) => {
      const statusMap: Record<string, 'available' | 'booked' | 'blocked'> = {};
      const showKey = buildShowKey(movieId, screenId, showDate, showTime);

      // 1. Seeded baseline booked seats for that screen
      const seeded = BASE_BOOKED_SEEDS[screenId] || [];
      seeded.forEach((seatId) => {
        statusMap[seatId] = 'booked';
      });

      // 2. Confirmed / Pending customer bookings matching this show
      bookings.forEach((b) => {
        if (
          b.bookingStatus !== 'Cancelled' &&
          b.movie.id === movieId &&
          b.screen.id === screenId &&
          b.date === showDate &&
          b.showTime.time === showTime
        ) {
          b.seats.forEach((s) => {
            statusMap[s] = 'booked';
          });
        }
      });

      // 3. Explicit seatOverrides (from Supabase show_seats or Admin Seat Management)
      seatOverrides
        .filter((o) => o.showKey === showKey)
        .forEach((o) => {
          statusMap[o.seatId] = o.status;
        });

      return statusMap;
    },
    [bookings, seatOverrides]
  );

  const updateSeatsStatus = async (
    movieId: string,
    screenId: string,
    showDate: string,
    showTime: string,
    seatIds: string[],
    status: 'available' | 'booked' | 'blocked'
  ): Promise<{ ok: boolean; error?: string }> => {
    const showKey = buildShowKey(movieId, screenId, showDate, showTime);

    if (supabase && supabaseStatus === 'connected') {
      const upsertRows = seatIds.map((seatId) => ({
        show_key: showKey,
        seat_id: seatId,
        status,
        updated_at: new Date().toISOString()
      }));
      const { error } = await supabase
        .from('show_seats')
        .upsert(upsertRows, { onConflict: 'show_key,seat_id' });
      if (error) return { ok: false, error: error.message };
    }

    setSeatOverrides((prev) => {
      const filtered = prev.filter((o) => !(o.showKey === showKey && seatIds.includes(o.seatId)));
      const additions: SeatOverride[] = seatIds.map((seatId) => ({
        showKey,
        seatId,
        status
      }));
      const next = [...filtered, ...additions];
      persistLocal(STORAGE_KEYS.SEAT_OVERRIDES, next);
      return next;
    });

    return { ok: true };
  };

  // Create Booking Atomically
  const createBooking = async (
    bookingInput: BookingDetails,
    showId?: string
  ): Promise<{ ok: boolean; error?: string; booking?: BookingDetails }> => {
    if (isShowExpired(bookingInput.date, bookingInput.showTime.time)) {
      return {
        ok: false,
        error: 'This showtime has already started or expired. Please select an upcoming date and showtime.'
      };
    }

    const showKey = buildShowKey(
      bookingInput.movie.id,
      bookingInput.screen.id,
      bookingInput.date,
      bookingInput.showTime.time
    );

    // Prevent double-booking in current state
    const currentSeatStatuses = getSeatStatusForShow(
      bookingInput.movie.id,
      bookingInput.screen.id,
      bookingInput.date,
      bookingInput.showTime.time
    );
    const conflictSeat = bookingInput.seats.find(
      (s) => currentSeatStatuses[s] === 'booked' || currentSeatStatuses[s] === 'blocked'
    );
    if (conflictSeat) {
      return {
        ok: false,
        error: `Seat ${conflictSeat} is no longer available. Please pick another seat.`
      };
    }

    let txId = `TXN-${bookingInput.bookingId.replace('CV-', '')}`;

    if (supabase && supabaseStatus === 'connected') {
      const { data, error } = await supabase.rpc('create_atomic_booking', {
        p_booking_ref: bookingInput.bookingId,
        p_show_id: showId || null,
        p_show_key: showKey,
        p_movie_id: bookingInput.movie.id,
        p_movie_title: bookingInput.movie.title,
        p_screen_id: bookingInput.screen.id,
        p_screen_name: bookingInput.screen.name,
        p_show_date: bookingInput.date,
        p_show_time: bookingInput.showTime.time,
        p_show_period: bookingInput.showTime.period,
        p_seats: bookingInput.seats,
        p_customer_name: bookingInput.customerName,
        p_phone_number: bookingInput.mobileNumber,
        p_subtotal: bookingInput.subtotal,
        p_convenience_fee: bookingInput.convenienceFee,
        p_gst: bookingInput.gst,
        p_total_amount: bookingInput.totalAmount
      });

      if (error) {
        await refreshAllData();
        return { ok: false, error: error.message };
      }

      if (data?.transaction_id) {
        txId = data.transaction_id;
      }
    }

    const finalBooking: BookingDetails = {
      ...bookingInput,
      showId,
      bookingStatus: 'Confirmed'
    };

    const nextBookings = [finalBooking, ...bookings];
    setBookings(nextBookings);
    persistLocal(STORAGE_KEYS.BOOKINGS, nextBookings);

    // Sync seat overrides
    setSeatOverrides((prev) => {
      const filtered = prev.filter(
        (o) => !(o.showKey === showKey && finalBooking.seats.includes(o.seatId))
      );
      const additions: SeatOverride[] = finalBooking.seats.map((seatId) => ({
        showKey,
        seatId,
        status: 'booked',
        bookingId: finalBooking.bookingId
      }));
      const next = [...filtered, ...additions];
      persistLocal(STORAGE_KEYS.SEAT_OVERRIDES, next);
      return next;
    });

    // Record dummy payment confirmation
    const newPayment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      transactionId: txId,
      bookingId: finalBooking.bookingId,
      customerName: finalBooking.customerName,
      phoneNumber: finalBooking.mobileNumber,
      amount: finalBooking.totalAmount,
      paymentMethod: 'Demo Payment (Simulated)',
      paymentStatus: 'Paid',
      provider: 'Demo Payment',
      createdAt: finalBooking.bookingTimestamp
    };
    const nextPayments = [newPayment, ...payments];
    setPayments(nextPayments);
    persistLocal(STORAGE_KEYS.PAYMENTS, nextPayments);

    return { ok: true, booking: finalBooking };
  };

  const updateBookingStatus = async (
    bookingId: string,
    status: BookingStatus
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = bookings.find((b) => b.bookingId === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };

    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase
        .from('bookings')
        .update({ booking_status: status })
        .eq('booking_ref', bookingId);
      if (error) return { ok: false, error: error.message };
    }

    const nextBookings = bookings.map((b) =>
      b.bookingId === bookingId ? { ...b, bookingStatus: status } : b
    );
    setBookings(nextBookings);
    persistLocal(STORAGE_KEYS.BOOKINGS, nextBookings);

    // If cancelled, release the seats back to available
    const seatState = status === 'Cancelled' ? 'available' : 'booked';
    await updateSeatsStatus(
      target.movie.id,
      target.screen.id,
      target.date,
      target.showTime.time,
      target.seats,
      seatState
    );

    return { ok: true };
  };

  const updatePaymentStatus = async (
    paymentId: string,
    status: PaymentStatus,
    method?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (supabase && supabaseStatus === 'connected') {
      const updatePayload: Record<string, string> = { payment_status: status };
      if (method) updatePayload.payment_method = method;
      const { error } = await supabase.from('payments').update(updatePayload).eq('id', paymentId);
      if (error) return { ok: false, error: error.message };
    }

    const nextPayments = payments.map((p) =>
      p.id === paymentId
        ? { ...p, paymentStatus: status, paymentMethod: method || p.paymentMethod }
        : p
    );
    setPayments(nextPayments);
    persistLocal(STORAGE_KEYS.PAYMENTS, nextPayments);
    return { ok: true };
  };

  const updateSettings = async (nextSettings: TheaterSettings): Promise<{ ok: boolean; error?: string }> => {
    if (supabase && supabaseStatus === 'connected') {
      const { error } = await supabase
        .from('theater_settings')
        .update({
          theater_name: nextSettings.theaterName,
          tagline: nextSettings.tagline,
          address: nextSettings.address,
          phone: nextSettings.phone,
          email: nextSettings.email,
          convenience_fee_per_ticket: nextSettings.convenienceFeePerTicket,
          gst_rate_percent: nextSettings.gstRatePercent,
          updated_at: new Date().toISOString()
        })
        .eq('id', 1);
      if (error) return { ok: false, error: error.message };
    }

    setSettings(nextSettings);
    persistLocal(STORAGE_KEYS.SETTINGS, nextSettings);
    return { ok: true };
  };

  return (
    <CineverseDataContext.Provider
      value={{
        movies,
        shows,
        bookings,
        payments,
        seatOverrides,
        settings,
        isLoadingData,
        supabaseStatus,
        refreshAllData,
        addMovie,
        updateMovie,
        deleteMovie,
        uploadPosterFile,
        addShow,
        updateShow,
        deleteShow,
        getSeatStatusForShow,
        updateSeatsStatus,
        createBooking,
        updateBookingStatus,
        updatePaymentStatus,
        updateSettings
      }}
    >
      {children}
    </CineverseDataContext.Provider>
  );
};

export function useCineverseData(): CineverseDataContextValue {
  const ctx = useContext(CineverseDataContext);
  if (!ctx) {
    throw new Error('useCineverseData must be used within CineverseDataProvider');
  }
  return ctx;
}
