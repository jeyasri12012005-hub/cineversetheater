import React, { useMemo, useState } from 'react';
import {
  Ticket,
  IndianRupee,
  Film,
  CalendarClock,
  Armchair,
  ArrowUpRight,
  TrendingUp
} from 'lucide-react';
import { useCineverseData } from '../context/CineverseDataContext';
import { THEATRE_SCREENS } from '../data/movies';

interface AdminDashboardProps {
  onNavigateTab: (tab: 'dashboard' | 'movies' | 'shows' | 'seats' | 'bookings' | 'payments' | 'reports') => void;
}

const TOTAL_SEATS_PER_SCREEN = 88; // 30 Executive + 42 Premium + 16 VIP Recliner

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigateTab }) => {
  const { movies, shows, bookings, seatOverrides } = useCineverseData();
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.bookingStatus !== 'Cancelled'),
    [bookings]
  );

  const totalRevenue = useMemo(
    () => activeBookings.reduce((sum, b) => sum + b.totalAmount, 0),
    [activeBookings]
  );

  const upcomingShowsCount = useMemo(
    () => shows.filter((s) => s.isActive).length,
    [shows]
  );

  // Calculate total available seats across active shows (or 3 screens baseline)
  const seatSummary = useMemo(() => {
    const activeShowCount = Math.max(upcomingShowsCount, THEATRE_SCREENS.length);
    const totalCapacity = activeShowCount * TOTAL_SEATS_PER_SCREEN;
    const bookedSeatsFromBookings = activeBookings.reduce((sum, b) => sum + b.ticketCount, 0);
    const blockedCount = seatOverrides.filter((o) => o.status === 'blocked').length;
    // Baseline seeded seats across 3 screens (12 + 11 + 8 = 31)
    const available = Math.max(0, totalCapacity - 31 - bookedSeatsFromBookings - blockedCount);
    return {
      available,
      totalCapacity
    };
  }, [upcomingShowsCount, activeBookings, seatOverrides]);

  // Last 7 days revenue & booking counts for SVG chart
  const last7DaysChart = useMemo(() => {
    const days: { label: string; dateKey: string; revenue: number; count: number }[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
      const dateKey = d.toISOString().split('T')[0];
      const fullDateStr = d.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      const dayBookings = activeBookings.filter(
        (b) => b.date === dateKey || b.date === fullDateStr || b.bookingTimestamp.includes(d.toLocaleDateString())
      );

      days.push({
        label,
        dateKey,
        revenue: dayBookings.reduce((s, b) => s + b.totalAmount, 0),
        count: dayBookings.length
      });
    }
    return days;
  }, [activeBookings]);

  const maxChartRevenue = useMemo(
    () => Math.max(1000, ...last7DaysChart.map((d) => d.revenue)),
    [last7DaysChart]
  );

  // Movie-wise booking share
  const movieDistribution = useMemo(() => {
    return movies.map((m) => {
      const mBookings = activeBookings.filter((b) => b.movie.id === m.id);
      const tickets = mBookings.reduce((s, b) => s + b.ticketCount, 0);
      const revenue = mBookings.reduce((s, b) => s + b.totalAmount, 0);
      return {
        id: m.id,
        title: m.title,
        status: m.status,
        tickets,
        revenue
      };
    });
  }, [movies, activeBookings]);

  const maxMovieTickets = useMemo(
    () => Math.max(1, ...movieDistribution.map((m) => m.tickets)),
    [movieDistribution]
  );

  const recentBookings = bookings.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Bookings */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span className="uppercase tracking-wider font-semibold">Total Bookings</span>
            <Ticket className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-nums text-3xl font-bold text-white">
              {activeBookings.length}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              {bookings.filter((b) => b.bookingStatus === 'Cancelled').length} cancelled
            </p>
          </div>
        </div>

        {/* Total Revenue */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span className="uppercase tracking-wider font-semibold">Total Revenue</span>
            <IndianRupee className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-nums text-3xl font-bold text-[#D4AF37]">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Gross box office & fees
            </p>
          </div>
        </div>

        {/* Total Movies */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span className="uppercase tracking-wider font-semibold">Total Movies</span>
            <Film className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-nums text-3xl font-bold text-white">
              {movies.length}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              {movies.filter((m) => m.status !== 'COMING SOON').length} active ·{' '}
              {movies.filter((m) => m.status === 'COMING SOON').length} upcoming
            </p>
          </div>
        </div>

        {/* Upcoming Shows */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span className="uppercase tracking-wider font-semibold">Upcoming Shows</span>
            <CalendarClock className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-nums text-3xl font-bold text-white">
              {upcomingShowsCount}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Across {THEATRE_SCREENS.length} luxury screens
            </p>
          </div>
        </div>

        {/* Available Seats */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span className="uppercase tracking-wider font-semibold">Available Seats</span>
            <Armchair className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3">
            <div className="font-mono-nums text-3xl font-bold text-emerald-400">
              {seatSummary.available}
            </div>
            <p className="text-xs text-neutral-500 mt-1 font-mono-nums">
              of {seatSummary.totalCapacity} total capacity
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Revenue Chart */}
        <div className="lg:col-span-2 bg-[#0e070a] border border-[#3A0715] rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-serif-brand text-lg font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#D4AF37]" />
                <span>7-Day Booking Revenue</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Daily ticket revenue across all screens
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('reports')}
              className="text-xs text-[#D4AF37] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full Reports</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative h-56 w-full flex items-end gap-3 pt-6 pb-2 px-2 border-b border-[#3A0715]/70">
            {last7DaysChart.map((day, idx) => {
              const barPct = day.revenue > 0 ? Math.max(10, Math.round((day.revenue / maxChartRevenue) * 100)) : 4;
              const isHovered = hoveredDayIdx === idx;
              return (
                <div
                  key={day.dateKey}
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-2 relative group cursor-pointer"
                >
                  {/* Hover Tooltip */}
                  {isHovered && (
                    <div className="absolute -top-2 z-20 bg-[#1a0a10] border border-[#D4AF37]/60 px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap shadow-xl">
                      <div className="font-mono-nums font-bold text-[#D4AF37]">
                        ₹{day.revenue.toLocaleString('en-IN')}
                      </div>
                      <div className="text-neutral-400 font-mono-nums">
                        {day.count} {day.count === 1 ? 'booking' : 'bookings'}
                      </div>
                    </div>
                  )}

                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${barPct}%` }}
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        day.revenue > 0
                          ? 'bg-gradient-to-t from-[#3A0715] via-[#AA820A] to-[#D4AF37] group-hover:brightness-125'
                          : 'bg-neutral-800/70'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-neutral-400 font-mono-nums truncate max-w-full">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Movie-wise Performance */}
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif-brand text-lg font-bold text-white">
                Movie Breakdown
              </h2>
              <button
                onClick={() => onNavigateTab('movies')}
                className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            <div className="space-y-4">
              {movieDistribution.map((item) => {
                const widthPct = item.tickets > 0 ? Math.max(8, Math.round((item.tickets / maxMovieTickets) * 100)) : 0;
                return (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-neutral-200 truncate pr-2">{item.title}</span>
                      <span className="font-mono-nums text-[#D4AF37] shrink-0">
                        {item.tickets} tix · ₹{item.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full bg-gradient-to-r from-[#A30D28] to-[#D4AF37] rounded-full transition-all duration-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#3A0715]/60 text-xs text-neutral-400 flex items-center justify-between">
            <span>Active Catalog</span>
            <span className="font-mono-nums text-white font-semibold">{movies.length} Movies</span>
          </div>
        </div>
      </div>

      {/* Recent Bookings Table */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#3A0715] flex items-center justify-between">
          <div>
            <h2 className="font-serif-brand text-lg font-bold text-white">
              Recent Bookings
            </h2>
            <p className="text-xs text-neutral-400">
              Latest customer reservations synced in real time
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('bookings')}
            className="px-3.5 py-1.5 bg-[#19090f] hover:bg-[#3A0715] text-[#D4AF37] border border-[#3A0715] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            View All Bookings
          </button>
        </div>

        {recentBookings.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-neutral-300 font-medium">
              No customer bookings recorded yet.
            </p>
            <p className="text-xs text-neutral-500">
              Bookings made on the public Ticket Booking page will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3A0715]/70 text-[11px] uppercase tracking-wider text-neutral-400 bg-[#12060a]">
                  <th className="py-3 px-4 font-semibold">Booking ID</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Movie</th>
                  <th className="py-3 px-4 font-semibold">Show & Screen</th>
                  <th className="py-3 px-4 font-semibold">Seats</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40 text-xs">
                {recentBookings.map((b) => (
                  <tr key={b.bookingId} className="hover:bg-[#16080d] transition-colors">
                    <td className="py-3 px-4 font-mono-nums font-bold text-[#D4AF37]">
                      {b.bookingId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{b.customerName}</div>
                      <div className="text-neutral-500 font-mono-nums">{b.mobileNumber}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-neutral-200">{b.movie.title}</td>
                    <td className="py-3 px-4 text-neutral-400">
                      <div>{b.showTime.time}</div>
                      <div className="text-[11px] text-neutral-500 truncate max-w-[160px]">{b.screen.name}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-nums text-neutral-200">
                      {b.seats.join(', ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-nums font-bold text-white">
                      ₹{b.totalAmount}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[11px] font-semibold ${
                          b.bookingStatus === 'Cancelled'
                            ? 'text-red-400'
                            : b.bookingStatus === 'Pending'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {b.bookingStatus || 'Confirmed'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
