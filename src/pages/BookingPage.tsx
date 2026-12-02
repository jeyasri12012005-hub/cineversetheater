import React, { useState, useId, useMemo, useEffect } from 'react';
import { Movie, MovieFilter, ShowTime, TheatreScreen, BookingDetails } from '../types';
import { THEATRE_SCREENS, SHOW_TIMES, SEAT_PRICES } from '../data/movies';
import { useCineverseData } from '../context/CineverseDataContext';
import { MovieCard } from '../components/MovieCard';
import {
  formatFullDateString,
  isPastCalendarDate,
  isShowExpired,
  getFirstUpcomingDateAndTime
} from '../utils/dateTimeFilter';
import {
  Calendar,
  Clock,
  Tv,
  CheckCircle2,
  Ticket,
  User,
  Phone,
  ArrowLeft,
  Sparkles,
  Printer,
  RotateCcw,
  AlertCircle,
  CreditCard
} from 'lucide-react';

interface BookingPageProps {
  selectedMovieFromHome?: Movie | null;
  onClearMovieSelection?: () => void;
  onNavigateHome: () => void;
}

export const BookingPage: React.FC<BookingPageProps> = ({
  selectedMovieFromHome,
  onClearMovieSelection,
  onNavigateHome
}) => {
  const { movies, shows, settings, getSeatStatusForShow, createBooking } = useCineverseData();

  // Filters for movie catalog
  const [activeFilter, setActiveFilter] = useState<MovieFilter>('All Movies');

  // Booking Flow Steps State
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(selectedMovieFromHome || null);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  // Real-time local clock for automatic expiry of past dates & elapsed showtimes
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Determine initial valid upcoming date & showtime (auto-advances to tomorrow if all today's shows passed)
  const initialUpcoming = useMemo(
    () => getFirstUpcomingDateAndTime(SHOW_TIMES, new Date(), SHOW_TIMES[2]),
    []
  );

  // Full Month Calendar Navigation State
  const [currentMonth, setCurrentMonth] = useState(
    () => new Date(initialUpcoming.dateObj.getFullYear(), initialUpcoming.dateObj.getMonth(), 1)
  );

  const getDaysInMonth = (year: number, month: number) => {
    const date = new Date(year, month, 1);
    const days = [];
    while (date.getMonth() === month) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  };

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const monthName = currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' });
  const daysInMonth = useMemo(() => getDaysInMonth(year, month), [year, month]);

  const upcomingDaysInMonth = useMemo(
    () => daysInMonth.filter((dayDate) => !isPastCalendarDate(dayDate, now)),
    [daysInMonth, now]
  );

  const canGoPrevMonth =
    year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth());

  const prevMonth = () => {
    if (!canGoPrevMonth) return;
    setCurrentMonth(new Date(year, month - 1, 1));
  };
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));

  // Default selected date initialized to nearest upcoming date with available shows
  const [selectedDate, setSelectedDate] = useState<string>(initialUpcoming.fullDateString);

  const [selectedTime, setSelectedTime] = useState<ShowTime>(initialUpcoming.firstTime);
  const [selectedScreen, setSelectedScreen] = useState<TheatreScreen>(THEATRE_SCREENS[0]);

  // Selected Seats set
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);

  // Customer Form
  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [formErrors, setFormErrors] = useState<{ name?: string; mobile?: string }>({});

  // Confirmation state
  const [confirmedBooking, setConfirmedBooking] = useState<BookingDetails | null>(null);

  // Unique component ID for form inputs
  const nameInputId = useId();
  const mobileInputId = useId();

  // Filtered movies list (synced with Admin updates)
  const filteredMovies = useMemo(() => {
    if (activeFilter === 'Tamil') {
      return movies.filter((m) => m.language === 'Tamil');
    }
    if (activeFilter === 'English') {
      return movies.filter((m) => m.language === 'English');
    }
    if (activeFilter === 'Horror') {
      return movies.filter((m) => m.genre.toLowerCase().includes('horror'));
    }
    return movies;
  }, [activeFilter, movies]);

  // Scheduled shows configured in Admin for the currently selected movie (upcoming & non-expired only)
  const movieScheduledShows = useMemo(() => {
    if (!selectedMovie) return [];
    return shows.filter(
      (s) => s.movieId === selectedMovie.id && s.isActive && !isShowExpired(s.showDate, s.showTime, now)
    );
  }, [selectedMovie, shows, now]);

  // Active show pricing (uses Admin show pricing if matching scheduled show exists, else standard prices)
  const activeMatchingShow = useMemo(() => {
    if (!selectedMovie) return undefined;
    return movieScheduledShows.find((s) => {
      const showFormattedDate = new Date(`${s.showDate}T00:00:00`).toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      return (
        (s.showDate === selectedDate || showFormattedDate === selectedDate) &&
        s.screenId === selectedScreen.id &&
        s.showTime === selectedTime.time
      );
    });
  }, [selectedMovie, movieScheduledShows, selectedDate, selectedScreen.id, selectedTime.time]);

  const activePrices = useMemo(() => {
    if (activeMatchingShow) {
      return {
        Executive: activeMatchingShow.priceExecutive,
        Premium: activeMatchingShow.pricePremium,
        'VIP Recliner': activeMatchingShow.priceVip
      };
    }
    return SEAT_PRICES;
  }, [activeMatchingShow]);

  // Available Show Times (merges default SHOW_TIMES with any custom upcoming show times for this movie)
  const displayShowTimes = useMemo(() => {
    const customTimes: ShowTime[] = [];
    movieScheduledShows.forEach((s) => {
      if (!SHOW_TIMES.some((d) => d.time === s.showTime) && !customTimes.some((c) => c.time === s.showTime)) {
        customTimes.push({
          id: `custom-${s.id}`,
          period: s.period,
          time: s.showTime
        });
      }
    });
    return [...SHOW_TIMES, ...customTimes];
  }, [movieScheduledShows]);

  // Filter showtimes against current local date & time (hide expired showtimes for today)
  const availableShowTimesForSelectedDate = useMemo(() => {
    if (isPastCalendarDate(selectedDate, now)) return [];
    return displayShowTimes.filter((st) => !isShowExpired(selectedDate, st.time, now));
  }, [displayShowTimes, selectedDate, now]);

  const isSelectedShowExpired = useMemo(
    () =>
      isPastCalendarDate(selectedDate, now) ||
      availableShowTimesForSelectedDate.length === 0 ||
      isShowExpired(selectedDate, selectedTime.time, now),
    [selectedDate, availableShowTimesForSelectedDate.length, selectedTime.time, now]
  );

  // Keep selectedDate & selectedTime automatically synced to valid upcoming slots
  useEffect(() => {
    if (isPastCalendarDate(selectedDate, now)) {
      const nextValid = getFirstUpcomingDateAndTime(displayShowTimes, now);
      setSelectedDate(nextValid.fullDateString);
      setCurrentMonth(new Date(nextValid.dateObj.getFullYear(), nextValid.dateObj.getMonth(), 1));
      setSelectedTime(nextValid.firstTime);
      setSelectedSeatIds([]);
      return;
    }

    if (
      availableShowTimesForSelectedDate.length > 0 &&
      !availableShowTimesForSelectedDate.some((st) => st.time === selectedTime.time)
    ) {
      setSelectedTime(availableShowTimesForSelectedDate[0]);
      setSelectedSeatIds([]);
    }
  }, [selectedDate, selectedTime.time, availableShowTimesForSelectedDate, displayShowTimes, now]);

  const handleJumpToNextUpcomingDate = () => {
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setSelectedDate(formatFullDateString(tomorrow));
    setCurrentMonth(new Date(tomorrow.getFullYear(), tomorrow.getMonth(), 1));
    if (displayShowTimes.length > 0) {
      setSelectedTime(displayShowTimes[0]);
    }
    setSelectedSeatIds([]);
  };

  // 2D Cinema Seats Layout Definition synchronized with live seat status
  const seatLayout = useMemo(() => {
    const rows = [
      { row: 'A', tier: 'Executive' as const, seats: 10, price: activePrices.Executive },
      { row: 'B', tier: 'Executive' as const, seats: 10, price: activePrices.Executive },
      { row: 'C', tier: 'Executive' as const, seats: 10, price: activePrices.Executive },
      { row: 'D', tier: 'Premium' as const, seats: 12, price: activePrices.Premium },
      { row: 'E', tier: 'Premium' as const, seats: 12, price: activePrices.Premium },
      { row: 'F', tier: 'Premium' as const, seats: 12, price: activePrices.Premium },
      { row: 'G', tier: 'Premium' as const, seats: 12, price: activePrices.Premium },
      { row: 'H', tier: 'VIP Recliner' as const, seats: 8, price: activePrices['VIP Recliner'] },
      { row: 'J', tier: 'VIP Recliner' as const, seats: 8, price: activePrices['VIP Recliner'] }
    ];

    const seatStatusMap = selectedMovie
      ? getSeatStatusForShow(selectedMovie.id, selectedScreen.id, selectedDate, selectedTime.time)
      : {};

    const bookedList = Object.entries(seatStatusMap)
      .filter(([, status]) => status === 'booked' || status === 'blocked')
      .map(([seatId]) => seatId);

    return { rows, bookedList, seatStatusMap };
  }, [selectedMovie, selectedScreen.id, selectedDate, selectedTime.time, activePrices, getSeatStatusForShow]);

  // Handle seat click
  const toggleSeat = (seatId: string) => {
    if (isSelectedShowExpired || seatLayout.bookedList.includes(seatId)) return;

    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      } else {
        if (prev.length >= 8) {
          alert('Maximum 8 seats can be selected per booking.');
          return prev;
        }
        return [...prev, seatId];
      }
    });
  };

  // Calculate pricing breakdown
  const pricingBreakdown = useMemo(() => {
    let subtotal = 0;
    const tierMap: Record<string, { count: number; unitPrice: number }> = {};

    selectedSeatIds.forEach((id) => {
      const rowLetter = id.charAt(0);
      const rowDef = seatLayout.rows.find((r) => r.row === rowLetter);
      if (rowDef) {
        subtotal += rowDef.price;
        if (!tierMap[rowDef.tier]) {
          tierMap[rowDef.tier] = { count: 0, unitPrice: rowDef.price };
        }
        tierMap[rowDef.tier].count += 1;
      }
    });

    const tierBreakdown = Object.entries(tierMap).map(([tier, data]) => ({
      tier,
      count: data.count,
      unitPrice: data.unitPrice
    }));

    // Realistic fees: Convenience fee + GST
    const convenienceFee = selectedSeatIds.length * (settings.convenienceFeePerTicket ?? 25);
    const gst = Math.round(convenienceFee * ((settings.gstRatePercent ?? 18) / 100));
    const totalAmount = subtotal + convenienceFee + gst;

    return {
      subtotal,
      convenienceFee,
      gst,
      totalAmount,
      tierBreakdown
    };
  }, [selectedSeatIds, seatLayout, settings.convenienceFeePerTicket, settings.gstRatePercent]);

  // Validate and submit booking atomically
  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingBooking) return;

    const errors: { name?: string; mobile?: string } = {};

    if (!customerName.trim() || customerName.trim().length < 3) {
      errors.name = 'Please enter a valid customer name (at least 3 characters).';
    }

    const cleanMobile = mobileNumber.replace(/\D/g, '');
    if (!cleanMobile || cleanMobile.length !== 10) {
      errors.mobile = 'Please enter a valid 10-digit mobile number.';
    }

    if (selectedSeatIds.length === 0) {
      alert('Please select at least one seat to proceed with booking.');
      return;
    }

    if (!selectedMovie) {
      alert('Please select a movie to continue.');
      return;
    }

    const latestNow = new Date();
    if (
      isPastCalendarDate(selectedDate, latestNow) ||
      isShowExpired(selectedDate, selectedTime.time, latestNow)
    ) {
      setNow(latestNow);
      alert('No upcoming shows available for this time. Please choose an upcoming showtime.');
      return;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setIsSubmittingBooking(true);

    const randomCode = Math.floor(100000 + Math.random() * 900000);
    const bookingRef = `CV-${randomCode}`;

    const newBooking: BookingDetails = {
      bookingId: bookingRef,
      showId: activeMatchingShow?.id,
      movie: selectedMovie,
      date: selectedDate,
      showTime: selectedTime,
      screen: selectedScreen,
      seats: [...selectedSeatIds].sort(),
      seatTierBreakdown: pricingBreakdown.tierBreakdown,
      customerName: customerName.trim(),
      mobileNumber: cleanMobile,
      ticketCount: selectedSeatIds.length,
      subtotal: pricingBreakdown.subtotal,
      convenienceFee: pricingBreakdown.convenienceFee,
      gst: pricingBreakdown.gst,
      totalAmount: pricingBreakdown.totalAmount,
      bookingTimestamp: new Date().toLocaleString(),
      bookingStatus: 'Confirmed'
    };

    const result = await createBooking(newBooking, activeMatchingShow?.id);
    setIsSubmittingBooking(false);

    if (!result.ok) {
      alert(result.error || 'Could not complete booking. Please try again.');
      setSelectedSeatIds([]);
      return;
    }

    setConfirmedBooking(result.booking || newBooking);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetBooking = () => {
    setConfirmedBooking(null);
    setSelectedSeatIds([]);
    setCustomerName('');
    setMobileNumber('');
    setFormErrors({});
  };

  const handleBookViaWhatsApp = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!selectedMovie) {
      alert('Please select a movie first.');
      return;
    }
    if (selectedSeatIds.length === 0) {
      alert('Please select at least one seat to proceed with booking via WhatsApp.');
      return;
    }
    const latestNow = new Date();
    if (
      isPastCalendarDate(selectedDate, latestNow) ||
      isShowExpired(selectedDate, selectedTime.time, latestNow)
    ) {
      setNow(latestNow);
      alert('No upcoming shows available for this time. Please choose an upcoming showtime.');
      return;
    }

    const messageLines = [
      `*CINEVERSE CINEMAS - TICKET BOOKING*`,
      `--------------------------------`,
      `🎬 *Movie:* ${selectedMovie.title} (${selectedMovie.language})`,
      `📅 *Date:* ${selectedDate}`,
      `⏰ *Showtime:* ${selectedTime.time} (${selectedTime.period})`,
      `🏛️ *Screen:* ${selectedScreen.name}`,
      `💺 *Seats (${selectedSeatIds.length}):* ${[...selectedSeatIds].sort().join(', ')}`,
      `💰 *Total Amount:* ₹${pricingBreakdown.totalAmount}`,
      customerName.trim() ? `👤 *Customer Name:* ${customerName.trim()}` : null,
      mobileNumber.trim() ? `📱 *Mobile Number:* ${mobileNumber.trim()}` : null,
      `--------------------------------`,
      `Hello CINEVERSE team, I would like to book these tickets at South Veli, Madurai. Please confirm availability.`
    ].filter(Boolean).join('\n');

    const whatsappUrl = `https://wa.me/919751331659?text=${encodeURIComponent(messageLines)}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div className="w-full min-h-screen py-10 bg-[#080808] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {confirmedBooking ? (
          <div className="max-w-3xl mx-auto animate-in zoom-in-95 duration-300">
            <div className="text-center mb-8">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 mb-4 shadow-[0_0_25px_rgba(34,197,94,0.3)]">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h1 className="font-serif-brand text-3xl sm:text-4xl font-extrabold text-white">
                BOOKING CONFIRMED!
              </h1>
              <p className="text-sm text-neutral-300 mt-2">
                Your cinematic experience at CINEVERSE is officially reserved.
              </p>
            </div>

            <div className="bg-[#120609] border-2 border-[#D4AF37] rounded-2xl overflow-hidden shadow-[0_15px_40px_rgba(58,7,21,0.8)] relative">
              <div className="bg-gradient-to-r from-[#D4AF37] via-[#F3DE8A] to-[#AA820A] px-6 py-4 flex items-center justify-between text-black">
                <div className="flex items-center gap-2">
                  <Ticket className="w-5 h-5" />
                  <span className="font-serif-brand font-black text-lg tracking-wider">
                    CINEVERSE DIGITAL PASS
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-widest font-bold block">
                    BOOKING REFERENCE
                  </span>
                  <span className="font-mono-nums font-black text-base tracking-wider">
                    {confirmedBooking.bookingId}
                  </span>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row gap-6 items-start">
                  {confirmedBooking.movie.poster ? (
                    <img
                      src={confirmedBooking.movie.poster}
                      alt={confirmedBooking.movie.title}
                      referrerPolicy="no-referrer"
                      className="w-24 sm:w-32 aspect-[2/3] object-cover rounded-lg border border-[#D4AF37]/50 shadow-md shrink-0"
                    />
                  ) : (
                    <div className="w-24 sm:w-32 aspect-[2/3] bg-[#3A0715] rounded-lg border border-dashed border-[#D4AF37]/40 flex flex-col items-center justify-center p-2 text-center shrink-0">
                      <Sparkles className="w-6 h-6 text-[#D4AF37] mb-1" />
                      <span className="text-[10px] text-[#D4AF37] font-bold">CINEVERSE</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-neutral-400">
                      <span className="text-[#D4AF37] font-bold">{confirmedBooking.movie.language}</span>
                      <span>·</span>
                      <span>{confirmedBooking.movie.genre}</span>
                      <span>·</span>
                      <span className="bg-neutral-800 text-neutral-200 px-1.5 py-0.5 rounded text-[10px] font-mono-nums font-bold">
                        {confirmedBooking.movie.certificate}
                      </span>
                    </div>

                    <h2 className="font-serif-brand text-2xl sm:text-3xl font-bold text-white">
                      {confirmedBooking.movie.title}
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm">
                      <div className="flex items-center gap-2 text-neutral-300">
                        <Calendar className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        <span>{confirmedBooking.date}</span>
                      </div>
                      <div className="flex items-center gap-2 text-neutral-300">
                        <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        <span>{confirmedBooking.showTime.time} ({confirmedBooking.showTime.period})</span>
                      </div>
                      <div className="flex items-center gap-2 text-neutral-300 sm:col-span-2">
                        <Tv className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        <span>{confirmedBooking.screen.name}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="relative py-2">
                  <div className="border-t-2 border-dashed border-[#3A0715]" />
                  <div className="absolute -left-10 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#080808]" />
                  <div className="absolute -right-10 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#080808]" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-[#18090d] p-5 rounded-xl border border-[#3A0715]">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-neutral-400 block mb-1">
                      Reserved Seats ({confirmedBooking.ticketCount})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {confirmedBooking.seats.map((seat) => (
                        <span
                          key={seat}
                          className="px-2.5 py-1 bg-[#D4AF37] text-black font-black text-xs font-mono-nums rounded shadow"
                        >
                          {seat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs uppercase tracking-wider text-neutral-400 block mb-1">
                      Guest Information
                    </span>
                    <p className="font-semibold text-white text-sm">{confirmedBooking.customerName}</p>
                    <p className="text-xs text-neutral-400 font-mono-nums">
                      +91 {confirmedBooking.mobileNumber}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
                  <div>
                    <span className="text-xs text-neutral-400 block">Total Amount Paid</span>
                    <span className="text-xs text-[#D4AF37]">
                      {confirmedBooking.ticketCount} Tickets · All Taxes Included
                    </span>
                  </div>
                  <div className="font-mono-nums text-2xl sm:text-3xl font-black text-[#D4AF37]">
                    ₹{confirmedBooking.totalAmount}
                  </div>
                </div>

                <div className="bg-amber-950/40 border border-amber-600/40 rounded-lg p-3 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">Simulated Booking Record:</strong> This is an interactive demo for demonstration purposes. No real bank charges were processed. Your ticket reference is saved locally.
                  </div>
                </div>

                <div className="text-center text-xs text-neutral-400 pt-2">
                  <p className="font-semibold text-white">CINEVERSE CINEMAS</p>
                  <p>South Veli, Madurai – 625001 · Phone: 9751331659</p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => window.print()}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#D4AF37]" />
                <span>Print Ticket</span>
              </button>

              <button
                onClick={handleResetBooking}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black rounded-lg text-xs font-extrabold uppercase tracking-wider hover:opacity-95 transition-opacity cursor-pointer shadow-lg"
              >
                <RotateCcw className="w-4 h-4 text-black" />
                <span>Book Another Movie</span>
              </button>

              <button
                onClick={onNavigateHome}
                className="w-full sm:w-auto px-6 py-3 text-neutral-400 hover:text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            <div className="border-b border-[#3A0715] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37] mb-2">
                  <Ticket className="w-4 h-4" />
                  <span>Box Office Portal</span>
                </div>
                <h1 className="font-serif-brand text-3xl sm:text-5xl font-black text-white">
                  TICKET BOOKING
                </h1>
                <p className="text-sm text-neutral-400 mt-2">
                  Select your film, showtime, and preferred seating across our 3 luxury screens.
                </p>
              </div>

              {selectedMovie && (
                <button
                  onClick={() => {
                    setSelectedMovie(null);
                    if (onClearMovieSelection) onClearMovieSelection();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#18090d] border border-[#3A0715] text-xs text-[#D4AF37] hover:text-white transition-colors cursor-pointer self-start md:self-auto"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Choose Another Movie</span>
                </button>
              )}
            </div>

            {!selectedMovie ? (
              <div className="space-y-8 animate-in fade-in duration-300">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-1.5 p-1 bg-[#120508] border border-[#3A0715] rounded-lg">
                    {(['All Movies', 'Tamil', 'English', 'Horror'] as MovieFilter[]).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setActiveFilter(filter)}
                        className={`px-4 py-2 text-xs font-bold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                          activeFilter === filter
                            ? 'bg-[#D4AF37] text-black shadow-[0_0_12px_rgba(212,175,55,0.4)]'
                            : 'text-neutral-400 hover:text-white hover:bg-neutral-900/60'
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>

                  <span className="text-xs text-neutral-400 font-mono-nums">
                    Showing {filteredMovies.length} of {movies.length} Verified Titles
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {filteredMovies.map((movie) => (
                    <MovieCard
                      key={movie.id}
                      movie={movie}
                      onBook={(m) => {
                        setSelectedMovie(m);
                        window.scrollTo({ top: 300, behavior: 'smooth' });
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-10 animate-in fade-in duration-300">
                <div className="bg-gradient-to-r from-[#24060e] via-[#120407] to-[#080808] border border-[#3A0715] rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="flex items-center gap-5">
                    {selectedMovie.poster ? (
                      <img
                        src={selectedMovie.poster}
                        alt={selectedMovie.title}
                        referrerPolicy="no-referrer"
                        className="w-20 aspect-[2/3] object-cover rounded-md border border-[#D4AF37]/40 shadow-lg"
                      />
                    ) : (
                      <div className="w-20 aspect-[2/3] bg-[#3A0715] rounded-md border border-dashed border-[#D4AF37]/30 flex flex-col items-center justify-center p-2 text-center">
                        <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 mb-1">
                        <span className="text-[#D4AF37] font-semibold">{selectedMovie.language}</span>
                        <span>·</span>
                        <span>{selectedMovie.genre}</span>
                        <span>·</span>
                        <span className="font-mono-nums">{selectedMovie.duration}</span>
                      </div>
                      <h2 className="font-serif-brand text-2xl sm:text-3xl font-bold text-white">
                        {selectedMovie.title}
                      </h2>
                      <p className="text-xs text-neutral-400 mt-1 max-w-xl line-clamp-1">
                        {selectedMovie.synopsis}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedMovie(null)}
                    className="text-xs text-[#D4AF37] hover:underline uppercase tracking-wider shrink-0 cursor-pointer"
                  >
                    Change Movie
                  </button>
                </div>

                {/* ========================================================
                    STEP 2: FULL MONTH INTERACTIVE CALENDAR DATE SELECTOR
                    ======================================================== */}
                <div className="space-y-4 bg-slate-950/80 border border-[#3A0715] p-6 rounded-2xl shadow-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                      <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                        2
                      </span>
                      <span>Select Date (Full Month Calendar)</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={prevMonth}
                        disabled={!canGoPrevMonth}
                        className={`px-3 py-1.5 bg-[#120508] rounded-lg border border-[#3A0715] text-xs font-bold transition ${
                          canGoPrevMonth
                            ? 'hover:bg-[#3A0715] text-[#D4AF37] cursor-pointer'
                            : 'text-neutral-600 opacity-50 cursor-not-allowed'
                        }`}
                      >
                        &larr; Prev
                      </button>
                      <span className="font-serif-brand text-sm font-bold tracking-wider text-[#D4AF37]">
                        {monthName}
                      </span>
                      <button
                        type="button"
                        onClick={nextMonth}
                        className="px-3 py-1.5 bg-[#120508] hover:bg-[#3A0715] text-[#D4AF37] rounded-lg border border-[#3A0715] text-xs font-bold transition cursor-pointer"
                      >
                        Next &rarr;
                      </button>
                    </div>
                  </div>

                  {/* Weekdays Header */}
                  <div className="grid grid-cols-7 gap-2 text-center text-xs text-neutral-400 font-semibold pt-2">
                    <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
                  </div>

                  {/* Days Grid (Only Upcoming Dates >= Today Displayed) */}
                  {upcomingDaysInMonth.length === 0 ? (
                    <div className="py-6 text-center text-xs text-neutral-400 space-y-2">
                      <p>No upcoming dates left in {monthName}.</p>
                      <button
                        type="button"
                        onClick={nextMonth}
                        className="px-4 py-2 bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/40 rounded-lg font-semibold cursor-pointer"
                      >
                        View Next Month
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-7 gap-2">
                      {upcomingDaysInMonth.map((dayDate, idx) => {
                        const fullDateString = formatFullDateString(dayDate);
                        const isSelected = selectedDate === fullDateString;
                        const isToday = now.toDateString() === dayDate.toDateString();
                        const startCols = [
                          'col-start-1',
                          'col-start-2',
                          'col-start-3',
                          'col-start-4',
                          'col-start-5',
                          'col-start-6',
                          'col-start-7'
                        ];
                        const colStartClass = idx === 0 ? startCols[dayDate.getDay()] : '';

                        return (
                          <button
                            key={fullDateString}
                            type="button"
                            onClick={() => {
                              setSelectedDate(fullDateString);
                              setSelectedSeatIds([]);
                            }}
                            className={`${colStartClass} p-3 rounded-xl flex flex-col items-center justify-center text-xs font-bold transition-all duration-300 cursor-pointer ${
                              isSelected
                                ? 'bg-gradient-to-tr from-[#AA820A] via-[#D4AF37] to-[#F3DE8A] text-black shadow-[0_0_20px_rgba(212,175,55,0.7)] scale-105 border border-amber-200 font-black'
                                : isToday
                                ? 'bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/60 shadow-[0_0_10px_rgba(212,175,55,0.3)]'
                                : 'bg-[#0f070a]/80 hover:bg-[#1a0c10] text-neutral-300 border border-neutral-800'
                            }`}
                          >
                            <span className="text-sm font-serif-brand">{dayDate.getDate()}</span>
                            <span className="text-[9px] opacity-70 font-normal uppercase">
                              {dayDate.toLocaleString('default', { weekday: 'short' })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="text-xs text-neutral-400 pt-1 text-center font-mono-nums">
                    Selected Date: <strong className="text-[#D4AF37]">{selectedDate}</strong>
                  </div>
                </div>

                {/* Admin-Scheduled Shows Quick Select (shown when shows are configured for this movie) */}
                {movieScheduledShows.length > 0 && (
                  <div className="bg-[#120508] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                        Scheduled Shows for {selectedMovie.title}
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        Click a show to auto-fill Date, Time & Screen
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {movieScheduledShows.map((s) => {
                        const formattedDate = new Date(`${s.showDate}T00:00:00`).toLocaleDateString('en-US', {
                          weekday: 'long',
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        });
                        const isActiveShow =
                          selectedDate === formattedDate &&
                          selectedScreen.id === s.screenId &&
                          selectedTime.time === s.showTime;

                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedDate(formattedDate);
                              setSelectedTime({ id: `custom-${s.id}`, period: s.period, time: s.showTime });
                              const matchedScreen = THEATRE_SCREENS.find((sc) => sc.id === s.screenId);
                              if (matchedScreen) setSelectedScreen(matchedScreen);
                              setSelectedSeatIds([]);
                            }}
                            className={`px-3.5 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                              isActiveShow
                                ? 'bg-[#3A0715] border-[#D4AF37] text-white shadow-[0_0_12px_rgba(212,175,55,0.3)]'
                                : 'bg-[#0f070a] border-neutral-800 text-neutral-300 hover:border-[#D4AF37]/50'
                            }`}
                          >
                            <span className="font-bold text-[#D4AF37] block">{s.showDate} · {s.showTime}</span>
                            <span className="text-[11px] text-neutral-400">{s.screenName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 3 & STEP 4: SHOW TIME & THEATRE SCREEN */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                      <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                        3
                      </span>
                      <span>Select Show Time</span>
                    </div>

                    {availableShowTimesForSelectedDate.length === 0 ? (
                      <div className="p-5 rounded-xl border border-[#3A0715] bg-[#0f070a] text-center space-y-3">
                        <p className="text-xs text-neutral-300 font-medium">
                          No upcoming shows available for this time
                        </p>
                        <button
                          type="button"
                          onClick={handleJumpToNextUpcomingDate}
                          className="px-4 py-2 rounded-lg bg-[#3A0715] hover:bg-[#520a1e] text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Switch to Next Upcoming Date
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {availableShowTimesForSelectedDate.map((st) => (
                          <button
                            key={st.id}
                            onClick={() => {
                              setSelectedTime(st);
                              setSelectedSeatIds([]);
                            }}
                            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                              selectedTime.time === st.time
                                ? 'bg-[#3A0715] border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.25)]'
                                : 'bg-[#0f070a] border-neutral-800 hover:border-neutral-700 text-neutral-300'
                            }`}
                          >
                            <div>
                              <span className="text-[11px] uppercase tracking-wider text-neutral-400 block font-semibold">
                                {st.period}
                              </span>
                              <span className="font-mono-nums text-base font-bold text-white block mt-0.5">
                                {st.time}
                              </span>
                            </div>
                            <Clock className={`w-4 h-4 ${selectedTime.time === st.time ? 'text-[#D4AF37]' : 'text-neutral-500'}`} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                      <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                        4
                      </span>
                      <span>Select Theatre Screen</span>
                    </div>

                    <div className="space-y-2.5">
                      {THEATRE_SCREENS.map((sc) => (
                        <button
                          key={sc.id}
                          onClick={() => {
                            setSelectedScreen(sc);
                            setSelectedSeatIds([]);
                          }}
                          className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                            selectedScreen.id === sc.id
                              ? 'bg-[#3A0715] border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.25)]'
                              : 'bg-[#0f070a] border-neutral-800 hover:border-neutral-700 text-neutral-300'
                          }`}
                        >
                          <div>
                            <span className="font-serif-brand font-bold text-sm text-white block">
                              {sc.name}
                            </span>
                            <span className="text-xs text-neutral-400">
                              {sc.tech} · {sc.sound}
                            </span>
                          </div>
                          <span className="text-xs text-[#D4AF37] font-mono-nums font-semibold">
                            {sc.format}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ========================================================
                    STEP 5: ULTRA-LUXURY MULTIPLEX SEAT LAYOUT
                    ======================================================== */}
                <div className="space-y-6 pt-4 border-t border-[#3A0715]/60">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                      <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                        5
                      </span>
                      <span>Seat Selection (Ultra-Luxury Multiplex Tier Layout)</span>
                    </div>

                    <div className="flex items-center gap-6 text-xs bg-slate-900/80 py-2 px-4 rounded-xl border border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-lg bg-slate-900 border border-slate-700 shadow-sm" />
                        <span className="text-neutral-300">Available</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-lg bg-gradient-to-tr from-[#AA820A] via-[#D4AF37] to-[#F3DE8A] shadow-[0_0_12px_rgba(212,175,55,0.8)] border border-amber-200" />
                        <span className="text-[#D4AF37] font-bold">Selected</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-lg bg-slate-950 border border-slate-900 opacity-40 line-through" />
                        <span className="text-neutral-500">Booked</span>
                      </div>
                    </div>
                  </div>

                  {/* Ultra-Luxury Cinema Auditorium Viewport */}
                  <div className="bg-[#0b0407] border border-[#D4AF37]/30 rounded-3xl p-6 sm:p-10 flex flex-col items-center overflow-x-auto shadow-2xl relative">
                    <div className="w-full max-w-xl mb-12 text-center flex flex-col items-center">
                      <div className="w-full h-3 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent rounded-full shadow-[0_0_30px_rgba(212,175,55,0.8)] mb-3 animate-pulse" />
                      <span className="text-xs uppercase tracking-[0.4em] text-[#D4AF37] font-bold">
                        SCREEN THIS WAY · DOLBY ATMOS 4K IMMERSION
                      </span>
                    </div>

                    <div className="space-y-6 w-full max-w-3xl min-w-[550px]">
                      {/* VIP Recliner Tier */}
                      <div className="bg-gradient-to-r from-[#1f070f] via-[#120408] to-[#1f070f] border border-[#D4AF37]/40 p-5 rounded-2xl shadow-xl backdrop-blur-md">
                        <div className="flex items-center justify-between text-xs text-[#D4AF37] font-black uppercase tracking-widest mb-4 border-b border-[#3A0715] pb-2">
                          <span>VIP Recliner Tier</span>
                          <span className="px-3 py-1 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/30 font-mono-nums">
                            ₹{activePrices['VIP Recliner']} per seat
                          </span>
                        </div>
                        <div className="space-y-3">
                          {seatLayout.rows
                            .filter((r) => r.tier === 'VIP Recliner')
                            .map((rowDef) => (
                              <div key={rowDef.row} className="flex items-center justify-center gap-3">
                                <span className="w-6 text-xs font-black text-[#D4AF37] font-mono-nums">
                                  {rowDef.row}
                                </span>
                                <div className="flex items-center gap-2">
                                  {Array.from({ length: rowDef.seats }, (_, i) => {
                                    const seatId = `${rowDef.row}${i + 1}`;
                                    const isBooked = seatLayout.bookedList.includes(seatId);
                                    const isSelected = selectedSeatIds.includes(seatId);

                                    return (
                                      <button
                                        key={seatId}
                                        type="button"
                                        onClick={() => toggleSeat(seatId)}
                                        disabled={isBooked}
                                        title={`${seatId} - VIP Recliner (₹${activePrices['VIP Recliner']})`}
                                        className={`px-3 py-2 rounded-xl text-xs font-mono-nums font-bold flex flex-col items-center justify-center transition-all duration-300 cursor-pointer min-w-[45px] ${
                                          isBooked
                                            ? 'bg-slate-950/40 text-neutral-600 border border-slate-900 cursor-not-allowed opacity-30 line-through'
                                            : isSelected
                                            ? 'bg-gradient-to-tr from-[#AA820A] via-[#D4AF37] to-[#F3DE8A] text-slate-950 font-extrabold shadow-[0_0_20px_rgba(212,175,55,0.7)] border border-amber-200 scale-105'
                                            : 'bg-slate-900 hover:bg-slate-800 text-neutral-300 border border-slate-700/80 hover:border-[#D4AF37]/60 hover:shadow-[0_0_12px_rgba(212,175,55,0.3)]'
                                        }`}
                                      >
                                        <span>{seatId}</span>
                                        <span className="text-[9px] opacity-60 font-normal">₹{activePrices['VIP Recliner']}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>

                      {/* Premium Tier */}
                      <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl shadow-lg backdrop-blur-md">
                        <div className="flex items-center justify-between text-xs text-neutral-300 font-bold uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">
                          <span>Premium Tier</span>
                          <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 font-mono-nums text-[#D4AF37]">
                            ₹{activePrices.Premium} per seat
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {seatLayout.rows
                            .filter((r) => r.tier === 'Premium')
                            .map((rowDef) => (
                              <div key={rowDef.row} className="flex items-center justify-center gap-3">
                                <span className="w-6 text-xs font-bold text-neutral-400 font-mono-nums">
                                  {rowDef.row}
                                </span>
                                <div className="flex items-center gap-2">
                                  {Array.from({ length: rowDef.seats }, (_, i) => {
                                    const seatId = `${rowDef.row}${i + 1}`;
                                    const isBooked = seatLayout.bookedList.includes(seatId);
                                    const isSelected = selectedSeatIds.includes(seatId);

                                    return (
                                      <button
                                        key={seatId}
                                        type="button"
                                        onClick={() => toggleSeat(seatId)}
                                        disabled={isBooked}
                                        title={`${seatId} - Premium (₹${activePrices.Premium})`}
                                        className={`px-3 py-2 rounded-xl text-xs font-mono-nums font-bold flex flex-col items-center justify-center transition-all duration-300 cursor-pointer min-w-[42px] ${
                                          isBooked
                                            ? 'bg-slate-950/40 text-neutral-600 border border-slate-900 cursor-not-allowed opacity-30 line-through'
                                            : isSelected
                                            ? 'bg-gradient-to-tr from-[#AA820A] via-[#D4AF37] to-[#F3DE8A] text-slate-950 font-extrabold shadow-[0_0_20px_rgba(212,175,55,0.7)] border border-amber-200 scale-105'
                                            : 'bg-slate-900 hover:bg-slate-800 text-neutral-300 border border-slate-700/80 hover:border-[#D4AF37]/50 hover:shadow-[0_0_10px_rgba(212,175,55,0.2)]'
                                        }`}
                                      >
                                        <span>{seatId}</span>
                                        <span className="text-[9px] opacity-60 font-normal">₹{activePrices.Premium}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>

                      {/* Executive Tier */}
                      <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-2xl shadow-lg backdrop-blur-md">
                        <div className="flex items-center justify-between text-xs text-neutral-400 font-bold uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">
                          <span>Executive Tier</span>
                          <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 font-mono-nums text-[#D4AF37]">
                            ₹{activePrices.Executive} per seat
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {seatLayout.rows
                            .filter((r) => r.tier === 'Executive')
                            .map((rowDef) => (
                              <div key={rowDef.row} className="flex items-center justify-center gap-3">
                                <span className="w-6 text-xs font-bold text-neutral-400 font-mono-nums">
                                  {rowDef.row}
                                </span>
                                <div className="flex items-center gap-2">
                                  {Array.from({ length: rowDef.seats }, (_, i) => {
                                    const seatId = `${rowDef.row}${i + 1}`;
                                    const isBooked = seatLayout.bookedList.includes(seatId);
                                    const isSelected = selectedSeatIds.includes(seatId);

                                    return (
                                      <button
                                        key={seatId}
                                        type="button"
                                        onClick={() => toggleSeat(seatId)}
                                        disabled={isBooked}
                                        title={`${seatId} - Executive (₹${activePrices.Executive})`}
                                        className={`px-3 py-2 rounded-xl text-xs font-mono-nums font-bold flex flex-col items-center justify-center transition-all duration-300 cursor-pointer min-w-[42px] ${
                                          isBooked
                                            ? 'bg-slate-950/40 text-neutral-600 border border-slate-900 cursor-not-allowed opacity-30 line-through'
                                            : isSelected
                                            ? 'bg-gradient-to-tr from-[#AA820A] via-[#D4AF37] to-[#F3DE8A] text-slate-950 font-extrabold shadow-[0_0_20px_rgba(212,175,55,0.7)] border border-amber-200 scale-105'
                                            : 'bg-slate-900 hover:bg-slate-800 text-neutral-300 border border-slate-700/80 hover:border-[#D4AF37]/50 hover:shadow-[0_0_10px_rgba(212,175,55,0.2)]'
                                        }`}
                                      >
                                        <span>{seatId}</span>
                                        <span className="text-[9px] opacity-60 font-normal">₹{activePrices.Executive}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>

                    {/* Selected Seats summary chip bar */}
                    <div className="mt-8 pt-4 border-t border-slate-800 w-full max-w-xl flex items-center justify-between flex-wrap gap-4 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-neutral-400">Selected ({selectedSeatIds.length}):</span>
                        {selectedSeatIds.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {selectedSeatIds.map((s) => (
                              <span
                                key={s}
                                className="px-2 py-0.5 bg-[#D4AF37] text-black font-bold font-mono-nums rounded text-[11px]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-neutral-500 italic">No seats selected yet</span>
                        )}
                      </div>

                      {selectedSeatIds.length > 0 && (
                        <button
                          onClick={() => setSelectedSeatIds([])}
                          className="text-[11px] text-red-400 hover:underline cursor-pointer"
                        >
                          Clear Selection
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* ========================================================
                    STEPS 6 & 7: CUSTOMER DETAILS & BOOKING SUMMARY
                    ======================================================== */}
                <form onSubmit={handleConfirmBooking} className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-[#3A0715]">
                  <div className="space-y-5 bg-[#0f070a] border border-[#3A0715] p-6 sm:p-8 rounded-2xl">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                      <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                        6
                      </span>
                      <span>Customer Details</span>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label htmlFor={nameInputId} className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                          Customer Full Name *
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id={nameInputId}
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Enter your name"
                            className="w-full bg-[#170a0f] border border-neutral-800 focus:border-[#D4AF37] rounded-lg py-3 pl-10 pr-4 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                          />
                        </div>
                        {formErrors.name && (
                          <p className="text-xs text-red-400 mt-1">{formErrors.name}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor={mobileInputId} className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                          Mobile Number (10 Digits) *
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id={mobileInputId}
                            type="tel"
                            maxLength={10}
                            value={mobileNumber}
                            onChange={(e) => setMobileNumber(e.target.value)}
                            placeholder="e.g. 9751331659"
                            className="w-full bg-[#170a0f] border border-neutral-800 focus:border-[#D4AF37] rounded-lg py-3 pl-10 pr-4 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors font-mono-nums"
                          />
                        </div>
                        {formErrors.mobile && (
                          <p className="text-xs text-red-400 mt-1">{formErrors.mobile}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                          Number of Tickets
                        </label>
                        <div className="bg-[#170a0f] border border-neutral-800 rounded-lg p-3 text-sm flex items-center justify-between">
                          <span className="text-neutral-400">Total Seats Selected</span>
                          <span className="font-mono-nums font-bold text-white text-base">
                            {selectedSeatIds.length} {selectedSeatIds.length === 1 ? 'Ticket' : 'Tickets'}
                          </span>
                        </div>
                        {selectedSeatIds.length === 0 && (
                          <p className="text-xs text-amber-400/90 mt-1">
                            Please pick at least one seat from the 2D layout above.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-5 bg-[#120609] border-2 border-[#3A0715] p-6 sm:p-8 rounded-2xl flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-[#D4AF37] mb-4">
                        <span className="w-5 h-5 rounded-full bg-[#3A0715] border border-[#D4AF37] flex items-center justify-center text-[10px]">
                          7
                        </span>
                        <span>Booking Summary</span>
                      </div>

                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between pb-2 border-b border-neutral-800">
                          <span className="text-neutral-400">Movie Title</span>
                          <span className="font-bold text-white text-right">{selectedMovie.title}</span>
                        </div>

                        <div className="flex justify-between pb-2 border-b border-neutral-800">
                          <span className="text-neutral-400">Date & Showtime</span>
                          <span className="text-white text-right truncate max-w-[200px]">
                            {isSelectedShowExpired
                              ? 'No upcoming shows available for this time'
                              : `${selectedDate} · ${selectedTime.time}`}
                          </span>
                        </div>

                        <div className="flex justify-between pb-2 border-b border-neutral-800">
                          <span className="text-neutral-400">Auditorium Screen</span>
                          <span className="text-white text-right">{selectedScreen.name}</span>
                        </div>

                        <div className="flex justify-between pb-2 border-b border-neutral-800">
                          <span className="text-neutral-400">Selected Seats</span>
                          <span className="font-mono-nums font-semibold text-[#D4AF37] text-right">
                            {selectedSeatIds.length > 0 ? selectedSeatIds.join(', ') : 'None selected'}
                          </span>
                        </div>

                        {pricingBreakdown.tierBreakdown.map((t) => (
                          <div key={t.tier} className="flex justify-between text-xs text-neutral-400">
                            <span>{t.tier} ({t.count} × ₹{t.unitPrice})</span>
                            <span className="font-mono-nums">₹{t.count * t.unitPrice}</span>
                          </div>
                        ))}

                        <div className="flex justify-between text-xs text-neutral-400">
                          <span>Convenience Fee (₹25/ticket)</span>
                          <span className="font-mono-nums">₹{pricingBreakdown.convenienceFee}</span>
                        </div>

                        <div className="flex justify-between text-xs text-neutral-400">
                          <span>Integrated GST (18%)</span>
                          <span className="font-mono-nums">₹{pricingBreakdown.gst}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-6 border-t border-neutral-800 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs uppercase tracking-wider text-neutral-400 block">
                            Total Payable Amount
                          </span>
                          <span className="text-xs text-[#D4AF37]">
                            Includes all taxes & 3D glasses where applicable
                          </span>
                        </div>
                        <div className="font-mono-nums text-3xl font-black text-[#D4AF37]">
                          ₹{pricingBreakdown.totalAmount}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={selectedSeatIds.length === 0 || isSubmittingBooking || isSelectedShowExpired}
                        className={`w-full py-4 rounded-xl font-black text-sm tracking-widest uppercase transition-all flex items-center justify-center gap-2 cursor-pointer ${
                          selectedSeatIds.length === 0 || isSubmittingBooking || isSelectedShowExpired
                            ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                            : 'bg-gradient-to-r from-[#D4AF37] via-[#E6C764] to-[#AA820A] text-black shadow-[0_6px_25px_rgba(212,175,55,0.4)] hover:shadow-[0_8px_35px_rgba(212,175,55,0.6)] hover:scale-[1.01] active:scale-[0.99]'
                        }`}
                      >
                        <CreditCard className="w-5 h-5" />
                        <span>
                          {isSubmittingBooking
                            ? 'PROCESSING PAYMENT...'
                            : `PAY ₹${pricingBreakdown.totalAmount} & CONFIRM BOOKING (DEMO)`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleBookViaWhatsApp}
                        disabled={selectedSeatIds.length === 0 || isSelectedShowExpired}
                        className={`w-full py-3.5 rounded-xl font-black text-sm tracking-widest uppercase transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
                          selectedSeatIds.length === 0 || isSelectedShowExpired
                            ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                            : 'bg-[#25D366] hover:bg-[#20bd5a] text-black shadow-[0_4px_20px_rgba(37,211,102,0.3)] hover:shadow-[0_6px_25px_rgba(37,211,102,0.5)] hover:scale-[1.01] active:scale-[0.99]'
                        }`}
                      >
                        <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24">
                          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 14.99 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.1 7.42C8.94 7.42 8.79 7.43 8.64 7.61C8.47 7.79 7.97 8.27 7.97 9.24C7.97 10.21 8.68 11.14 8.78 11.27C8.88 11.4 10.15 13.38 12.13 14.23C13.75 14.93 14.1 14.81 14.47 14.77C14.96 14.72 15.93 14.19 16.14 13.6C16.34 13.01 16.34 12.51 16.28 12.4C16.22 12.3 16.07 12.24 15.84 12.13C15.61 12.02 14.5 11.47 14.29 11.4C14.08 11.32 13.93 11.28 13.78 11.51C13.63 11.74 13.19 12.28 13.06 12.43C12.93 12.58 12.8 12.6 12.57 12.49C12.34 12.37 11.6 12.13 10.73 11.35C10.05 10.74 9.59 9.99 9.46 9.76C9.33 9.53 9.45 9.41 9.56 9.3C9.67 9.19 9.8 9.02 9.92 8.89C10.04 8.76 10.08 8.66 10.16 8.5C10.24 8.34 10.2 8.2 10.14 8.09C10.08 7.98 9.65 6.91 9.47 6.47C9.3 6.04 9.12 6.1 8.98 6.09L8.64 6.08C8.5 6.08 8.35 6.13 9.1 7.42Z" />
                        </svg>
                        <span>BOOK VIA WHATSAPP</span>
                      </button>

                      <p className="text-[11px] text-center text-neutral-500">
                        Zero cancellation fee up to 2 hours prior to showtime · Instant digital pass
                      </p>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};