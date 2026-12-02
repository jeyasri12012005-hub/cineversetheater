import React, { useMemo, useState } from 'react';
import {
  Search,
  Eye,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  Ticket,
  Phone,
  Calendar,
  MapPin
} from 'lucide-react';
import { useCineverseData } from '../context/CineverseDataContext';
import { BookingDetails, BookingStatus } from '../types';

export const BookingManagement: React.FC = () => {
  const { bookings, updateBookingStatus } = useCineverseData();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [selectedBooking, setSelectedBooking] = useState<BookingDetails | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      const status = b.bookingStatus || 'Confirmed';
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.bookingId.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.mobileNumber.toLowerCase().includes(q) ||
        b.movie.title.toLowerCase().includes(q) ||
        b.seats.join(',').toLowerCase().includes(q)
      );
    });
  }, [bookings, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: bookings.length,
      confirmed: bookings.filter((b) => (b.bookingStatus || 'Confirmed') === 'Confirmed').length,
      pending: bookings.filter((b) => b.bookingStatus === 'Pending').length,
      cancelled: bookings.filter((b) => b.bookingStatus === 'Cancelled').length
    };
  }, [bookings]);

  const handleStatusChange = async (bookingId: string, nextStatus: BookingStatus) => {
    setUpdatingId(bookingId);
    setFeedback(null);
    const res = await updateBookingStatus(bookingId, nextStatus);
    setUpdatingId(null);

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Failed to update booking status.' });
      return;
    }

    setFeedback({
      type: 'success',
      text:
        nextStatus === 'Cancelled'
          ? `Booking ${bookingId} cancelled and seats released back to available.`
          : `Booking ${bookingId} updated to ${nextStatus}.`
    });

    if (selectedBooking && selectedBooking.bookingId === bookingId) {
      setSelectedBooking({ ...selectedBooking, bookingStatus: nextStatus });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-brand text-xl font-bold text-white">Booking Management</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Track reservations, inspect customer tickets, and manage cancellations with automatic seat release.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-nums">
          <span className="text-neutral-300">
            Total <strong className="text-white">{counts.all}</strong>
          </span>
          <span className="text-neutral-700">|</span>
          <span className="text-emerald-400">
            Confirmed <strong>{counts.confirmed}</strong>
          </span>
          <span className="text-neutral-700">|</span>
          <span className="text-amber-400">
            Pending <strong>{counts.pending}</strong>
          </span>
          <span className="text-neutral-700">|</span>
          <span className="text-red-400">
            Cancelled <strong>{counts.cancelled}</strong>
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-neutral-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Status Tabs */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Booking ID, Customer, Phone, Movie or Seat..."
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg py-2.5 pl-10 pr-4 text-xs text-white placeholder-neutral-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Confirmed', 'Pending', 'Cancelled'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#D4AF37] text-black'
                  : 'bg-[#150a0f] text-neutral-300 border border-[#3A0715] hover:border-[#D4AF37]/50'
              }`}
            >
              {status === 'ALL' ? 'All Bookings' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
        {filteredBookings.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Ticket className="w-8 h-8 text-neutral-600 mx-auto" />
            <p className="text-sm font-medium text-neutral-300">
              {bookings.length === 0 ? 'No customer bookings yet.' : 'No bookings match your search filter.'}
            </p>
            <p className="text-xs text-neutral-500">
              Bookings created on the public Ticket Booking flow sync here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3A0715] bg-[#12060a] text-[11px] uppercase tracking-wider text-neutral-400">
                  <th className="py-3.5 px-4 font-semibold">Booking ID</th>
                  <th className="py-3.5 px-4 font-semibold">Customer & Phone</th>
                  <th className="py-3.5 px-4 font-semibold">Movie</th>
                  <th className="py-3.5 px-4 font-semibold">Show Date & Time</th>
                  <th className="py-3.5 px-4 font-semibold">Selected Seats</th>
                  <th className="py-3.5 px-4 font-semibold">Booking Date</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Total</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40 text-xs">
                {filteredBookings.map((b) => {
                  const status: BookingStatus = b.bookingStatus || 'Confirmed';
                  const isUpdating = updatingId === b.bookingId;
                  return (
                    <tr key={b.bookingId} className="hover:bg-[#16080d] transition-colors">
                      <td className="py-3.5 px-4 font-mono-nums font-bold text-[#D4AF37] whitespace-nowrap">
                        {b.bookingId}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{b.customerName}</div>
                        <div className="text-neutral-400 font-mono-nums">{b.mobileNumber}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-neutral-100">{b.movie.title}</div>
                        <div className="text-[11px] text-neutral-500">{b.screen.name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-neutral-300">
                        <div className="truncate max-w-[180px]">{b.date}</div>
                        <div className="text-[11px] font-mono-nums text-[#D4AF37]">
                          {b.showTime.time} ({b.showTime.period})
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono-nums text-neutral-200 max-w-[150px]">
                        {b.seats.join(', ')}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-400 font-mono-nums text-[11px]">
                        {b.bookingTimestamp}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-nums font-bold text-white whitespace-nowrap">
                        ₹{b.totalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            status === 'Confirmed'
                              ? 'text-emerald-400'
                              : status === 'Pending'
                              ? 'text-amber-400'
                              : 'text-red-400'
                          }`}
                        >
                          {status === 'Confirmed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {status === 'Pending' && <Clock className="w-3.5 h-3.5" />}
                          {status === 'Cancelled' && <XCircle className="w-3.5 h-3.5" />}
                          <span>{status}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setSelectedBooking(b)}
                            className="p-1.5 rounded-lg bg-[#150a0f] hover:bg-[#3A0715] text-neutral-300 hover:text-[#D4AF37] border border-[#3A0715] transition-colors cursor-pointer"
                            title="Inspect Booking"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {status !== 'Confirmed' && (
                            <button
                              disabled={isUpdating}
                              onClick={() => handleStatusChange(b.bookingId, 'Confirmed')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Confirm
                            </button>
                          )}

                          {status !== 'Cancelled' && (
                            <button
                              disabled={isUpdating}
                              onClick={() => handleStatusChange(b.bookingId, 'Cancelled')}
                              className="px-2.5 py-1 rounded-lg bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-500/30 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Booking Inspection Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0e070a] border border-[#D4AF37]/40 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#3A0715] flex items-center justify-between bg-[#14070c]">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-bold">
                  Booking Record
                </p>
                <h3 className="font-mono-nums text-lg font-bold text-white">
                  {selectedBooking.bookingId}
                </h3>
              </div>
              <button
                onClick={() => setSelectedBooking(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-[#3A0715] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-neutral-500 block uppercase tracking-wider text-[10px]">
                    Customer Name
                  </span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">
                    {selectedBooking.customerName}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block uppercase tracking-wider text-[10px]">
                    Phone Number
                  </span>
                  <span className="text-sm font-mono-nums text-[#D4AF37] mt-0.5 inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    {selectedBooking.mobileNumber}
                  </span>
                </div>
              </div>

              <div className="bg-[#150a0f] border border-[#3A0715] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-400">Movie</span>
                  <span className="font-bold text-white text-sm">{selectedBooking.movie.title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-400 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" /> Screen
                  </span>
                  <span className="text-neutral-200">{selectedBooking.screen.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-400 inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" /> Show Date & Time
                  </span>
                  <span className="text-neutral-200 text-right">
                    {selectedBooking.date} · {selectedBooking.showTime.time}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-400">Seats ({selectedBooking.ticketCount})</span>
                  <span className="font-mono-nums font-bold text-[#D4AF37]">
                    {selectedBooking.seats.join(', ')}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[#3A0715] pt-4 font-mono-nums">
                <div className="flex justify-between text-neutral-400">
                  <span>Ticket Subtotal</span>
                  <span>₹{selectedBooking.subtotal}</span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>Convenience Fee</span>
                  <span>₹{selectedBooking.convenienceFee}</span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>GST</span>
                  <span>₹{selectedBooking.gst}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#3A0715]/60">
                  <span>Total Amount</span>
                  <span className="text-[#D4AF37]">₹{selectedBooking.totalAmount}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-neutral-500">
                  Booked: {selectedBooking.bookingTimestamp}
                </span>

                <div className="flex items-center gap-2">
                  {(['Confirmed', 'Pending', 'Cancelled'] as BookingStatus[]).map((st) => (
                    <button
                      key={st}
                      disabled={
                        updatingId === selectedBooking.bookingId ||
                        (selectedBooking.bookingStatus || 'Confirmed') === st
                      }
                      onClick={() => handleStatusChange(selectedBooking.bookingId, st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                        (selectedBooking.bookingStatus || 'Confirmed') === st
                          ? 'bg-[#D4AF37] text-black'
                          : 'bg-[#19090f] text-neutral-300 border border-[#3A0715] hover:border-[#D4AF37]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
