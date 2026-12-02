import React, { useState, useMemo } from 'react';
import { THEATRE_SCREENS, SHOW_TIMES } from '../data/movies';
import { useCineverseData } from '../context/CineverseDataContext';
import { Lock, Unlock, CheckCircle2, Armchair, AlertCircle } from 'lucide-react';
import {
  getLocalTodayIso,
  isShowExpired,
  getFirstUpcomingDateAndTime
} from '../utils/dateTimeFilter';

const SEAT_ROWS = [
  { row: 'A', tier: 'Executive', seats: 10 },
  { row: 'B', tier: 'Executive', seats: 10 },
  { row: 'C', tier: 'Executive', seats: 10 },
  { row: 'D', tier: 'Premium', seats: 12 },
  { row: 'E', tier: 'Premium', seats: 12 },
  { row: 'F', tier: 'Premium', seats: 12 },
  { row: 'G', tier: 'Premium', seats: 12 },
  { row: 'H', tier: 'VIP Recliner', seats: 8 },
  { row: 'J', tier: 'VIP Recliner', seats: 8 }
];

export const SeatManagement: React.FC = () => {
  const { movies, shows, getSeatStatusForShow, updateSeatsStatus } = useCineverseData();

  const todayIso = getLocalTodayIso();
  const initialUpcoming = useMemo(() => getFirstUpcomingDateAndTime(SHOW_TIMES, new Date()), []);

  const [selectedMovieId, setSelectedMovieId] = useState<string>(movies[0]?.id || '');
  const [selectedScreenId, setSelectedScreenId] = useState<string>(THEATRE_SCREENS[0].id);
  const [isoDate, setIsoDate] = useState<string>(initialUpcoming.isoDate);
  const [selectedTime, setSelectedTime] = useState<string>(initialUpcoming.firstTime.time);
  const [adminSelectedSeats, setAdminSelectedSeats] = useState<string[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const formattedShowDate = useMemo(() => {
    return new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }, [isoDate]);

  // Available upcoming show times (default + any custom upcoming ones for this movie)
  const availableTimes = useMemo(() => {
    const times = SHOW_TIMES.map((t) => t.time);
    shows
      .filter((s) => s.movieId === selectedMovieId && !isShowExpired(s.showDate, s.showTime))
      .forEach((s) => {
        if (!times.includes(s.showTime)) times.push(s.showTime);
      });
    return times.filter((t) => !isShowExpired(isoDate, t));
  }, [shows, selectedMovieId, isoDate]);

  const seatStatusMap = useMemo(() => {
    if (!selectedMovieId) return {};
    return getSeatStatusForShow(selectedMovieId, selectedScreenId, formattedShowDate, selectedTime);
  }, [selectedMovieId, selectedScreenId, formattedShowDate, selectedTime, getSeatStatusForShow]);

  // Compute live counts across 94 total seats (30 Exec + 48 Prem + 16 VIP = 94)
  const seatStats = useMemo(() => {
    let available = 0;
    let booked = 0;
    let blocked = 0;

    SEAT_ROWS.forEach((r) => {
      for (let i = 1; i <= r.seats; i++) {
        const id = `${r.row}${i}`;
        const st = seatStatusMap[id] || 'available';
        if (st === 'booked') booked++;
        else if (st === 'blocked') blocked++;
        else available++;
      }
    });

    return { available, booked, blocked, total: available + booked + blocked };
  }, [seatStatusMap]);

  const toggleAdminSeat = (seatId: string) => {
    setAdminSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const handleBulkAction = async (targetStatus: 'available' | 'booked' | 'blocked') => {
    if (adminSelectedSeats.length === 0 || !selectedMovieId) return;

    setIsUpdating(true);
    const res = await updateSeatsStatus(
      selectedMovieId,
      selectedScreenId,
      formattedShowDate,
      selectedTime,
      adminSelectedSeats,
      targetStatus
    );
    setIsUpdating(false);

    if (res.ok) {
      setFeedback({
        type: 'success',
        text: `Updated ${adminSelectedSeats.length} seat(s) (${adminSelectedSeats.join(', ')}) to "${targetStatus.toUpperCase()}". Synchronized with customer booking page.`
      });
      setAdminSelectedSeats([]);
    } else {
      setFeedback({ type: 'error', text: res.error || 'Failed to update seat status.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif-brand text-2xl font-bold text-white">Seat Management</h2>
        <p className="text-xs text-neutral-400 mt-1">
          Inspect live theater occupancy, block seats for VIP holds/maintenance, or release seats in real time.
        </p>
      </div>

      {/* Show Selector Controls */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <label className="block text-neutral-400 font-semibold uppercase tracking-wider mb-1.5">
            Movie
          </label>
          <select
            value={selectedMovieId}
            onChange={(e) => {
              setSelectedMovieId(e.target.value);
              setAdminSelectedSeats([]);
            }}
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white focus:outline-none"
          >
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} ({m.language})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-neutral-400 font-semibold uppercase tracking-wider mb-1.5">
            Theatre Screen
          </label>
          <select
            value={selectedScreenId}
            onChange={(e) => {
              setSelectedScreenId(e.target.value);
              setAdminSelectedSeats([]);
            }}
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white focus:outline-none"
          >
            {THEATRE_SCREENS.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-neutral-400 font-semibold uppercase tracking-wider mb-1.5">
            Show Date
          </label>
          <input
            type="date"
            min={todayIso}
            value={isoDate}
            onChange={(e) => {
              const nextDate = e.target.value;
              if (!nextDate || nextDate < todayIso) return;
              setIsoDate(nextDate);
              setAdminSelectedSeats([]);
              const firstValid = SHOW_TIMES.find((t) => !isShowExpired(nextDate, t.time));
              if (firstValid) setSelectedTime(firstValid.time);
            }}
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white font-mono-nums focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-neutral-400 font-semibold uppercase tracking-wider mb-1.5">
            Show Time
          </label>
          <select
            value={availableTimes.includes(selectedTime) ? selectedTime : availableTimes[0] || ''}
            disabled={availableTimes.length === 0}
            onChange={(e) => {
              setSelectedTime(e.target.value);
              setAdminSelectedSeats([]);
            }}
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white font-mono-nums focus:outline-none disabled:opacity-50"
          >
            {availableTimes.length === 0 ? (
              <option value="">No upcoming shows available for this time</option>
            ) : (
              availableTimes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Legend & Live Occupancy Counters */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-[#22C55E] border border-green-300" />
            <span className="text-neutral-200">
              Available (<strong className="font-mono-nums text-emerald-400">{seatStats.available}</strong>)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-[#EF4444] border border-red-300" />
            <span className="text-neutral-200">
              Booked (<strong className="font-mono-nums text-red-400">{seatStats.booked}</strong>)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-amber-600 border border-amber-300" />
            <span className="text-neutral-200">
              Blocked / VIP Hold (<strong className="font-mono-nums text-amber-400">{seatStats.blocked}</strong>)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-[#D4AF37] border border-amber-100" />
            <span className="text-[#D4AF37] font-semibold">
              Selected (<strong className="font-mono-nums">{adminSelectedSeats.length}</strong>)
            </span>
          </div>
        </div>

        {/* Admin Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={adminSelectedSeats.length === 0 || isUpdating}
            onClick={() => handleBulkAction('available')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-bold text-xs cursor-pointer transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Make Available</span>
          </button>
          <button
            disabled={adminSelectedSeats.length === 0 || isUpdating}
            onClick={() => handleBulkAction('blocked')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-bold text-xs cursor-pointer transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Block Seats</span>
          </button>
          <button
            disabled={adminSelectedSeats.length === 0 || isUpdating}
            onClick={() => handleBulkAction('booked')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-bold text-xs cursor-pointer transition-colors"
          >
            <Armchair className="w-3.5 h-3.5" />
            <span>Mark Booked</span>
          </button>
          {adminSelectedSeats.length > 0 && (
            <button
              onClick={() => setAdminSelectedSeats([])}
              className="text-xs text-neutral-400 hover:text-white px-2 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Full Theater 2D Layout */}
      <div className="bg-[#0b0407] border border-[#3A0715] rounded-2xl p-6 sm:p-10 flex flex-col items-center overflow-x-auto">
        <div className="w-full max-w-xl mb-10 text-center flex flex-col items-center">
          <div className="w-full h-2.5 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent rounded-full shadow-[0_0_20px_rgba(212,175,55,0.7)]" />
          <span className="text-[11px] uppercase tracking-[0.35em] text-[#D4AF37] font-bold mt-2.5">
            THEATER SCREEN · {formattedShowDate} · {selectedTime}
          </span>
        </div>

        <div className="space-y-5 w-full max-w-3xl min-w-[540px]">
          {(['VIP Recliner', 'Premium', 'Executive'] as const).map((tier) => (
            <div key={tier} className="bg-[#12060a] border border-[#3A0715]/80 p-4 rounded-xl">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF37] mb-3 border-b border-[#3A0715]/60 pb-1.5 flex items-center justify-between">
                <span>{tier} Tier</span>
                <span className="text-neutral-400 font-normal">Click seats to select for bulk action</span>
              </div>

              <div className="space-y-2">
                {SEAT_ROWS.filter((r) => r.tier === tier).map((rowDef) => (
                  <div key={rowDef.row} className="flex items-center justify-center gap-2">
                    <span className="w-6 text-xs font-bold font-mono-nums text-neutral-400">
                      {rowDef.row}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: rowDef.seats }, (_, idx) => {
                        const seatId = `${rowDef.row}${idx + 1}`;
                        const status = seatStatusMap[seatId] || 'available';
                        const isSelected = adminSelectedSeats.includes(seatId);

                        let colorCls = 'bg-[#22C55E] text-black hover:bg-emerald-400 border-emerald-300';
                        if (isSelected) {
                          colorCls =
                            'bg-[#D4AF37] text-black ring-2 ring-amber-200 scale-105 border-amber-100 shadow-[0_0_12px_rgba(212,175,55,0.9)]';
                        } else if (status === 'booked') {
                          colorCls = 'bg-[#EF4444] text-white hover:bg-red-500 border-red-400';
                        } else if (status === 'blocked') {
                          colorCls = 'bg-amber-600 text-black hover:bg-amber-500 border-amber-400';
                        }

                        return (
                          <button
                            key={seatId}
                            type="button"
                            onClick={() => toggleAdminSeat(seatId)}
                            title={`${seatId} · Current status: ${status.toUpperCase()}`}
                            className={`w-9 h-8 rounded-md text-[11px] font-mono-nums font-bold border transition-all cursor-pointer flex items-center justify-center ${colorCls}`}
                          >
                            {seatId}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
