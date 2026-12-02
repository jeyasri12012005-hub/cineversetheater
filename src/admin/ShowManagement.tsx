import React, { useState, useMemo } from 'react';
import { ShowSchedule } from '../types';
import { THEATRE_SCREENS, SHOW_TIMES, SEAT_PRICES } from '../data/movies';
import { useCineverseData } from '../context/CineverseDataContext';
import { getLocalTodayIso, isShowExpired, filterUpcomingShows } from '../utils/dateTimeFilter';
import {
  Plus,
  Calendar,
  Clock,
  Tv,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface ShowFormState {
  id?: string;
  movieId: string;
  screenId: string;
  showDate: string;
  period: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  showTime: string;
  priceExecutive: number;
  pricePremium: number;
  priceVip: number;
  isActive: boolean;
}

export const ShowManagement: React.FC = () => {
  const { movies, shows, addShow, updateShow, deleteShow } = useCineverseData();

  const [filterMovieId, setFilterMovieId] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const todayIso = getLocalTodayIso();

  const [form, setForm] = useState<ShowFormState>({
    movieId: movies[0]?.id || '',
    screenId: THEATRE_SCREENS[0].id,
    showDate: todayIso,
    period: 'Evening',
    showTime: '06:45 PM',
    priceExecutive: SEAT_PRICES.Executive,
    pricePremium: SEAT_PRICES.Premium,
    priceVip: SEAT_PRICES['VIP Recliner'],
    isActive: true
  });

  const upcomingShows = useMemo(() => filterUpcomingShows(shows), [shows]);

  const filteredShows = useMemo(() => {
    return upcomingShows.filter((s) => filterMovieId === 'ALL' || s.movieId === filterMovieId);
  }, [upcomingShows, filterMovieId]);

  const getMovieTitle = (movieId: string, fallback?: string) => {
    return movies.find((m) => m.id === movieId)?.title || fallback || 'Unknown Movie';
  };

  const openAddModal = () => {
    setIsEditing(false);
    setForm({
      movieId: movies[0]?.id || '',
      screenId: THEATRE_SCREENS[0].id,
      showDate: todayIso,
      period: 'Evening',
      showTime: '06:45 PM',
      priceExecutive: SEAT_PRICES.Executive,
      pricePremium: SEAT_PRICES.Premium,
      priceVip: SEAT_PRICES['VIP Recliner'],
      isActive: true
    });
    setFeedback(null);
    setIsModalOpen(true);
  };

  const openEditModal = (show: ShowSchedule) => {
    setIsEditing(true);
    setForm({
      id: show.id,
      movieId: show.movieId,
      screenId: show.screenId,
      showDate: show.showDate,
      period: show.period,
      showTime: show.showTime,
      priceExecutive: show.priceExecutive,
      pricePremium: show.pricePremium,
      priceVip: show.priceVip,
      isActive: show.isActive
    });
    setFeedback(null);
    setIsModalOpen(true);
  };

  const handleSaveShow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.movieId || !form.showDate || !form.showTime.trim()) {
      setFeedback({ type: 'error', text: 'Please select a movie, date, and show time.' });
      return;
    }

    if (isShowExpired(form.showDate, form.showTime.trim())) {
      setFeedback({
        type: 'error',
        text: 'Cannot schedule a show on a past date or an already-passed showtime.'
      });
      return;
    }

    const screenObj = THEATRE_SCREENS.find((s) => s.id === form.screenId) || THEATRE_SCREENS[0];
    const movieObj = movies.find((m) => m.id === form.movieId);

    setIsSaving(true);
    const payload = {
      movieId: form.movieId,
      movieTitle: movieObj?.title,
      screenId: screenObj.id,
      screenName: screenObj.name,
      showDate: form.showDate,
      period: form.period,
      showTime: form.showTime.trim(),
      priceExecutive: Number(form.priceExecutive) || SEAT_PRICES.Executive,
      pricePremium: Number(form.pricePremium) || SEAT_PRICES.Premium,
      priceVip: Number(form.priceVip) || SEAT_PRICES['VIP Recliner'],
      isActive: form.isActive
    };

    const res = isEditing && form.id
      ? await updateShow({ ...payload, id: form.id })
      : await addShow(payload);

    setIsSaving(false);

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not save show schedule.' });
      return;
    }

    setIsModalOpen(false);
    setFeedback({
      type: 'success',
      text: isEditing
        ? 'Show schedule updated and synced with Ticket Booking.'
        : 'New show added and published to Ticket Booking.'
    });
  };

  const handleDeleteShow = async (show: ShowSchedule) => {
    const res = await deleteShow(show.id);
    if (res.ok) {
      setFeedback({ type: 'success', text: 'Show removed from schedule.' });
    } else {
      setFeedback({ type: 'error', text: res.error || 'Failed to delete show.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-brand text-2xl font-bold text-white">Show Management</h2>
          <p className="text-xs text-neutral-400 mt-1">
            Schedule movie showtimes, assign screens, and adjust ticket pricing tiers.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black font-bold text-xs uppercase tracking-wider rounded-lg shadow-[0_4px_15px_rgba(212,175,55,0.3)] hover:brightness-105 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Show</span>
        </button>
      </div>

      {feedback && !isModalOpen && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter by Movie */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs text-neutral-400 font-semibold">Filter by Movie:</label>
          <select
            value={filterMovieId}
            onChange={(e) => setFilterMovieId(e.target.value)}
            className="bg-[#0e070a] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="ALL">All Movies ({upcomingShows.length} Shows)</option>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs font-mono-nums text-neutral-400">
          Showing {filteredShows.length} scheduled shows
        </span>
      </div>

      {/* Shows Table */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
        {filteredShows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Calendar className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
            <p className="text-sm text-neutral-300 font-medium">No shows scheduled for this selection.</p>
            <button
              onClick={openAddModal}
              className="px-4 py-2 bg-[#19090f] text-[#D4AF37] border border-[#D4AF37]/40 rounded-lg text-xs font-bold cursor-pointer"
            >
              Schedule First Show
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3A0715] text-[11px] uppercase tracking-wider text-neutral-400 bg-[#12060a]">
                  <th className="py-3 px-4 font-semibold">Movie</th>
                  <th className="py-3 px-4 font-semibold">Date & Time</th>
                  <th className="py-3 px-4 font-semibold">Screen</th>
                  <th className="py-3 px-4 font-semibold">Tier Pricing (Exec / Prem / VIP)</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40 text-xs">
                {filteredShows.map((show) => (
                  <tr key={show.id} className="hover:bg-[#16080d] transition-colors">
                    <td className="py-3 px-4 font-bold text-white text-sm">
                      {getMovieTitle(show.movieId, show.movieTitle)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono-nums text-[#D4AF37] font-semibold">{show.showDate}</div>
                      <div className="text-neutral-300 font-mono-nums">
                        {show.showTime} · {show.period}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-300">{show.screenName}</td>
                    <td className="py-3 px-4 font-mono-nums text-neutral-300">
                      ₹{show.priceExecutive} / ₹{show.pricePremium} / ₹{show.priceVip}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => updateShow({ ...show, isActive: !show.isActive })}
                        className={`text-[11px] font-bold uppercase cursor-pointer ${
                          show.isActive ? 'text-emerald-400' : 'text-neutral-500'
                        }`}
                      >
                        {show.isActive ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(show)}
                          className="p-2 rounded-lg bg-[#19090f] hover:bg-[#3A0715] text-neutral-300 hover:text-[#D4AF37] border border-[#3A0715] transition-colors cursor-pointer"
                          title="Edit show"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteShow(show)}
                          className="p-2 rounded-lg bg-[#19090f] hover:bg-red-950/60 text-neutral-300 hover:text-red-400 border border-[#3A0715] transition-colors cursor-pointer"
                          title="Delete show"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Show Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0e070a] border border-[#D4AF37]/50 rounded-2xl max-w-xl w-full p-6 sm:p-8 my-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#3A0715] pb-4">
              <div>
                <h3 className="font-serif-brand text-xl font-bold text-white">
                  {isEditing ? 'Edit Scheduled Show' : 'Schedule New Show'}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Show details sync directly into the customer Ticket Booking flow.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-neutral-900 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {feedback && (
              <div className="p-3 rounded-lg border bg-red-950/40 border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveShow} className="space-y-4 text-xs">
              <div>
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                  Select Movie *
                </label>
                <select
                  value={form.movieId}
                  onChange={(e) => setForm({ ...form, movieId: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                >
                  {movies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.language} · {m.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Tv className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Theatre Screen *</span>
                  </span>
                </label>
                <select
                  value={form.screenId}
                  onChange={(e) => setForm({ ...form, screenId: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                >
                  {THEATRE_SCREENS.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Show Date *
                  </label>
                  <input
                    type="date"
                    required
                    min={todayIso}
                    value={form.showDate}
                    onChange={(e) => setForm({ ...form, showDate: e.target.value })}
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white font-mono-nums focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Show Period *
                  </label>
                  <select
                    value={form.period}
                    onChange={(e) => {
                      const period = e.target.value as ShowFormState['period'];
                      const matched = SHOW_TIMES.find((t) => t.period === period);
                      setForm({
                        ...form,
                        period,
                        showTime: matched ? matched.time : form.showTime
                      });
                    }}
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white focus:outline-none"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Afternoon">Afternoon</option>
                    <option value="Evening">Evening</option>
                    <option value="Night">Night</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Show Time *</span>
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.showTime}
                    onChange={(e) => setForm({ ...form, showTime: e.target.value })}
                    placeholder="e.g. 06:45 PM"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white font-mono-nums focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-[#150a0f] border border-[#3A0715] p-4 rounded-xl">
                <div>
                  <label className="block text-neutral-400 font-semibold mb-1">Executive (₹)</label>
                  <input
                    type="number"
                    min={50}
                    value={form.priceExecutive}
                    onChange={(e) => setForm({ ...form, priceExecutive: Number(e.target.value) })}
                    className="w-full bg-[#0e070a] border border-[#3A0715] rounded-lg px-3 py-2 text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 font-semibold mb-1">Premium (₹)</label>
                  <input
                    type="number"
                    min={50}
                    value={form.pricePremium}
                    onChange={(e) => setForm({ ...form, pricePremium: Number(e.target.value) })}
                    className="w-full bg-[#0e070a] border border-[#3A0715] rounded-lg px-3 py-2 text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 font-semibold mb-1">VIP Recliner (₹)</label>
                  <input
                    type="number"
                    min={50}
                    value={form.priceVip}
                    onChange={(e) => setForm({ ...form, priceVip: Number(e.target.value) })}
                    className="w-full bg-[#0e070a] border border-[#3A0715] rounded-lg px-3 py-2 text-white font-mono-nums"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                <span>Show is active and open for customer booking</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#3A0715]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-neutral-900 text-neutral-300 hover:text-white font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Saving...' : isEditing ? 'Update Show' : 'Create Show'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
