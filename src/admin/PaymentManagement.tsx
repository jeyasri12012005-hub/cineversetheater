import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  X
} from 'lucide-react';
import { useCineverseData } from '../context/CineverseDataContext';
import { PaymentStatus } from '../types';

export const PaymentManagement: React.FC = () => {
  const { payments, updatePaymentStatus } = useCineverseData();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'ALL' && p.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.transactionId.toLowerCase().includes(q) ||
        p.bookingId.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.phoneNumber.toLowerCase().includes(q) ||
        p.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [payments, searchQuery, statusFilter]);

  const totals = useMemo(() => {
    const paid = payments
      .filter((p) => p.paymentStatus === 'Paid')
      .reduce((s, p) => s + p.amount, 0);
    const pending = payments
      .filter((p) => p.paymentStatus === 'Pending')
      .reduce((s, p) => s + p.amount, 0);
    const failed = payments
      .filter((p) => p.paymentStatus === 'Failed')
      .reduce((s, p) => s + p.amount, 0);
    return { paid, pending, failed };
  }, [payments]);

  const handleUpdatePayment = async (
    paymentId: string,
    status: PaymentStatus,
    method?: string
  ) => {
    setUpdatingId(paymentId);
    setFeedback(null);
    const res = await updatePaymentStatus(paymentId, status, method);
    setUpdatingId(null);

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Failed to update payment status.' });
      return;
    }

    setFeedback({
      type: 'success',
      text: `Payment record updated to ${status}${method ? ` (${method})` : ''}.`
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-brand text-xl font-bold text-white">Payment Management</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Monitor transaction IDs, customer payment statuses, and box-office settlements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-nums">
          <span className="text-emerald-400">
            Paid <strong>₹{totals.paid.toLocaleString('en-IN')}</strong>
          </span>
          <span className="text-neutral-700">|</span>
          <span className="text-amber-400">
            Pending <strong>₹{totals.pending.toLocaleString('en-IN')}</strong>
          </span>
          <span className="text-neutral-700">|</span>
          <span className="text-red-400">
            Failed <strong>₹{totals.failed.toLocaleString('en-IN')}</strong>
          </span>
        </div>
      </div>

      {/* Demo Payment Mode Notice */}
      <div className="bg-[#0e070a] border border-[#D4AF37]/30 rounded-xl p-4 flex items-center gap-3 text-xs text-neutral-300">
        <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>
          Customer bookings confirm immediately via the simulated Demo Payment button and can be reconciled or adjusted below.
        </span>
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

      {/* Search & Filter */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Transaction ID, Booking ID, Customer or Phone..."
            className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg py-2.5 pl-10 pr-4 text-xs text-white placeholder-neutral-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Paid', 'Pending', 'Failed'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#D4AF37] text-black'
                  : 'bg-[#150a0f] text-neutral-300 border border-[#3A0715] hover:border-[#D4AF37]/50'
              }`}
            >
              {status === 'ALL' ? 'All Transactions' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
        {filteredPayments.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <CreditCard className="w-8 h-8 text-neutral-600 mx-auto" />
            <p className="text-sm font-medium text-neutral-300">
              {payments.length === 0 ? 'No payment transactions logged yet.' : 'No matching transactions found.'}
            </p>
            <p className="text-xs text-neutral-500">
              Transaction entries are generated automatically when customers place bookings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3A0715] bg-[#12060a] text-[11px] uppercase tracking-wider text-neutral-400">
                  <th className="py-3.5 px-4 font-semibold">Transaction ID</th>
                  <th className="py-3.5 px-4 font-semibold">Booking ID</th>
                  <th className="py-3.5 px-4 font-semibold">Customer Details</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3.5 px-4 font-semibold">Payment Method</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Box Office Reconciliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40 text-xs">
                {filteredPayments.map((p) => {
                  const isUpdating = updatingId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-[#16080d] transition-colors">
                      <td className="py-3.5 px-4 font-mono-nums font-semibold text-neutral-200 whitespace-nowrap">
                        {p.transactionId}
                      </td>
                      <td className="py-3.5 px-4 font-mono-nums font-bold text-[#D4AF37] whitespace-nowrap">
                        {p.bookingId}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{p.customerName}</div>
                        <div className="text-neutral-400 font-mono-nums">{p.phoneNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-nums font-bold text-white whitespace-nowrap">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-neutral-200">{p.paymentMethod}</div>
                        <div className="text-[11px] text-neutral-500">{p.provider}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            p.paymentStatus === 'Paid'
                              ? 'text-emerald-400'
                              : p.paymentStatus === 'Pending'
                              ? 'text-amber-400'
                              : 'text-red-400'
                          }`}
                        >
                          {p.paymentStatus === 'Paid' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {p.paymentStatus === 'Pending' && <Clock className="w-3.5 h-3.5" />}
                          {p.paymentStatus === 'Failed' && <XCircle className="w-3.5 h-3.5" />}
                          <span>{p.paymentStatus}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {p.paymentStatus !== 'Paid' && (
                            <button
                              disabled={isUpdating}
                              onClick={() => handleUpdatePayment(p.id, 'Paid', 'Box Office Cash / UPI')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Mark Paid (Counter)
                            </button>
                          )}
                          {p.paymentStatus !== 'Pending' && (
                            <button
                              disabled={isUpdating}
                              onClick={() => handleUpdatePayment(p.id, 'Pending')}
                              className="px-2.5 py-1 rounded-lg bg-amber-950/50 hover:bg-amber-900/60 text-amber-300 border border-amber-500/30 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Set Pending
                            </button>
                          )}
                          {p.paymentStatus !== 'Failed' && (
                            <button
                              disabled={isUpdating}
                              onClick={() => handleUpdatePayment(p.id, 'Failed')}
                              className="px-2.5 py-1 rounded-lg bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-500/30 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Mark Failed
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
    </div>
  );
};
