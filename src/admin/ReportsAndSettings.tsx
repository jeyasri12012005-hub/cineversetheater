import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  Settings,
  Save,
  CheckCircle2,
  Database,
  ShieldCheck,
  User
} from 'lucide-react';
import { useCineverseData, TheaterSettings } from '../context/CineverseDataContext';
import { AdminProfile } from '../types';

interface ReportsAndSettingsProps {
  adminProfile: AdminProfile;
  isPreviewMode: boolean;
}

type SubTab = 'daily' | 'monthly' | 'revenue' | 'movies' | 'settings';

export const ReportsAndSettings: React.FC<ReportsAndSettingsProps> = ({
  adminProfile,
  isPreviewMode
}) => {
  const { bookings, movies, payments, settings, updateSettings, supabaseStatus } = useCineverseData();
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('daily');
  const [formSettings, setFormSettings] = useState<TheaterSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.bookingStatus !== 'Cancelled'),
    [bookings]
  );

  // Daily Booking Report grouped by show date
  const dailyReport = useMemo(() => {
    const map = new Map<
      string,
      { date: string; bookingsCount: number; tickets: number; revenue: number }
    >();
    activeBookings.forEach((b) => {
      const key = b.date || 'Unspecified';
      const existing = map.get(key) || { date: key, bookingsCount: 0, tickets: 0, revenue: 0 };
      existing.bookingsCount += 1;
      existing.tickets += b.ticketCount;
      existing.revenue += b.totalAmount;
      map.set(key, existing);
    });
    return Array.from(map.values());
  }, [activeBookings]);

  // Monthly Booking Report
  const monthlyReport = useMemo(() => {
    const map = new Map<
      string,
      { month: string; bookingsCount: number; tickets: number; revenue: number }
    >();
    activeBookings.forEach((b) => {
      const parsed = new Date(b.date);
      const monthLabel = isNaN(parsed.getTime())
        ? new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : parsed.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const existing = map.get(monthLabel) || {
        month: monthLabel,
        bookingsCount: 0,
        tickets: 0,
        revenue: 0
      };
      existing.bookingsCount += 1;
      existing.tickets += b.ticketCount;
      existing.revenue += b.totalAmount;
      map.set(monthLabel, existing);
    });
    return Array.from(map.values());
  }, [activeBookings]);

  // Revenue Summary
  const revenueBreakdown = useMemo(() => {
    const subtotal = activeBookings.reduce((s, b) => s + b.subtotal, 0);
    const convenienceFee = activeBookings.reduce((s, b) => s + b.convenienceFee, 0);
    const gst = activeBookings.reduce((s, b) => s + b.gst, 0);
    const gross = activeBookings.reduce((s, b) => s + b.totalAmount, 0);
    const collected = payments
      .filter((p) => p.paymentStatus === 'Paid')
      .reduce((s, p) => s + p.amount, 0);
    const pending = payments
      .filter((p) => p.paymentStatus === 'Pending')
      .reduce((s, p) => s + p.amount, 0);
    return { subtotal, convenienceFee, gst, gross, collected, pending };
  }, [activeBookings, payments]);

  // Movie-wise Report
  const movieWiseReport = useMemo(() => {
    return movies.map((m) => {
      const mBookings = activeBookings.filter((b) => b.movie.id === m.id);
      const tickets = mBookings.reduce((s, b) => s + b.ticketCount, 0);
      const revenue = mBookings.reduce((s, b) => s + b.totalAmount, 0);
      return {
        id: m.id,
        title: m.title,
        language: m.language,
        status: m.status,
        bookingsCount: mBookings.length,
        tickets,
        revenue
      };
    });
  }, [movies, activeBookings]);

  const handleExportCsv = () => {
    const headers = [
      'Booking ID',
      'Customer Name',
      'Phone',
      'Movie',
      'Screen',
      'Show Date',
      'Show Time',
      'Seats',
      'Subtotal',
      'Convenience Fee',
      'GST',
      'Total Amount',
      'Status'
    ];
    const rows = bookings.map((b) => [
      b.bookingId,
      `"${b.customerName.replace(/"/g, '""')}"`,
      b.mobileNumber,
      `"${b.movie.title.replace(/"/g, '""')}"`,
      `"${b.screen.name.replace(/"/g, '""')}"`,
      `"${b.date}"`,
      b.showTime.time,
      `"${b.seats.join(' ')}"`,
      b.subtotal,
      b.convenienceFee,
      b.gst,
      b.totalAmount,
      b.bookingStatus || 'Confirmed'
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cineverse-bookings-report-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSaveMessage(null);
    const res = await updateSettings(formSettings);
    setSavingSettings(false);
    if (res.ok) {
      setSaveMessage('Theater settings saved successfully.');
    } else {
      setSaveMessage(`Error saving settings: ${res.error}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-brand text-xl font-bold text-white">Reports & Settings</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Daily, monthly, revenue, and movie-wise performance reports alongside administrator preferences.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#19090f] hover:bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/40 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer self-start"
        >
          <Download className="w-4 h-4" />
          <span>Export Bookings CSV</span>
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#3A0715] pb-3">
        {(
          [
            { id: 'daily', label: 'Daily Reports' },
            { id: 'monthly', label: 'Monthly Reports' },
            { id: 'revenue', label: 'Revenue Breakdown' },
            { id: 'movies', label: 'Movie-wise Reports' },
            { id: 'settings', label: 'Admin Profile & Settings' }
          ] as { id: SubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#D4AF37] text-black'
                : 'bg-[#0e070a] text-neutral-300 border border-[#3A0715] hover:border-[#D4AF37]/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Daily Reports */}
      {activeSubTab === 'daily' && (
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#3A0715] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="font-serif-brand text-base font-bold text-white">Daily Booking Report</h3>
          </div>
          {dailyReport.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-400">
              No active bookings recorded yet for daily aggregation.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#3A0715] bg-[#12060a] text-[11px] uppercase tracking-wider text-neutral-400">
                    <th className="py-3 px-5">Show Date</th>
                    <th className="py-3 px-5 text-right">Bookings</th>
                    <th className="py-3 px-5 text-right">Tickets Sold</th>
                    <th className="py-3 px-5 text-right">Gross Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3A0715]/40 font-mono-nums">
                  {dailyReport.map((row) => (
                    <tr key={row.date} className="hover:bg-[#16080d]">
                      <td className="py-3.5 px-5 font-sans font-medium text-white">{row.date}</td>
                      <td className="py-3.5 px-5 text-right text-neutral-300">{row.bookingsCount}</td>
                      <td className="py-3.5 px-5 text-right text-neutral-300">{row.tickets}</td>
                      <td className="py-3.5 px-5 text-right font-bold text-[#D4AF37]">
                        ₹{row.revenue.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Monthly Reports */}
      {activeSubTab === 'monthly' && (
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#3A0715] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="font-serif-brand text-base font-bold text-white">Monthly Booking Report</h3>
          </div>
          {monthlyReport.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-400">
              No active bookings recorded yet for monthly aggregation.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#3A0715] bg-[#12060a] text-[11px] uppercase tracking-wider text-neutral-400">
                    <th className="py-3 px-5">Month</th>
                    <th className="py-3 px-5 text-right">Total Bookings</th>
                    <th className="py-3 px-5 text-right">Tickets Sold</th>
                    <th className="py-3 px-5 text-right">Monthly Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3A0715]/40 font-mono-nums">
                  {monthlyReport.map((row) => (
                    <tr key={row.month} className="hover:bg-[#16080d]">
                      <td className="py-3.5 px-5 font-sans font-semibold text-white">{row.month}</td>
                      <td className="py-3.5 px-5 text-right text-neutral-300">{row.bookingsCount}</td>
                      <td className="py-3.5 px-5 text-right text-neutral-300">{row.tickets}</td>
                      <td className="py-3.5 px-5 text-right font-bold text-[#D4AF37]">
                        ₹{row.revenue.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Revenue Report */}
      {activeSubTab === 'revenue' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5">
            <span className="text-xs uppercase tracking-wider text-neutral-400">Gross Box Office</span>
            <div className="font-mono-nums text-3xl font-bold text-[#D4AF37] mt-2">
              ₹{revenueBreakdown.gross.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1">All active reservations combined</p>
          </div>
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5">
            <span className="text-xs uppercase tracking-wider text-neutral-400">Net Ticket Subtotal</span>
            <div className="font-mono-nums text-3xl font-bold text-white mt-2">
              ₹{revenueBreakdown.subtotal.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1">Base seat revenue excluding fees & GST</p>
          </div>
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5">
            <span className="text-xs uppercase tracking-wider text-neutral-400">Convenience Fees & GST</span>
            <div className="font-mono-nums text-3xl font-bold text-white mt-2">
              ₹{(revenueBreakdown.convenienceFee + revenueBreakdown.gst).toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1 font-mono-nums">
              Fees: ₹{revenueBreakdown.convenienceFee} · GST: ₹{revenueBreakdown.gst}
            </p>
          </div>
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5">
            <span className="text-xs uppercase tracking-wider text-neutral-400">Verified Paid Collections</span>
            <div className="font-mono-nums text-3xl font-bold text-emerald-400 mt-2">
              ₹{revenueBreakdown.collected.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1">Settled via Box Office or Gateway</p>
          </div>
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-5">
            <span className="text-xs uppercase tracking-wider text-neutral-400">Pending Collections</span>
            <div className="font-mono-nums text-3xl font-bold text-amber-400 mt-2">
              ₹{revenueBreakdown.pending.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-neutral-500 mt-1">Awaiting Box Office settlement</p>
          </div>
        </div>
      )}

      {/* Movie-wise Reports */}
      {activeSubTab === 'movies' && (
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#3A0715]">
            <h3 className="font-serif-brand text-base font-bold text-white">Movie-wise Booking Report</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#3A0715] bg-[#12060a] text-[11px] uppercase tracking-wider text-neutral-400">
                  <th className="py-3 px-5">Movie Title</th>
                  <th className="py-3 px-5">Language</th>
                  <th className="py-3 px-5">Catalog Status</th>
                  <th className="py-3 px-5 text-right">Bookings</th>
                  <th className="py-3 px-5 text-right">Tickets Sold</th>
                  <th className="py-3 px-5 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40">
                {movieWiseReport.map((row) => (
                  <tr key={row.id} className="hover:bg-[#16080d]">
                    <td className="py-3.5 px-5 font-semibold text-white">{row.title}</td>
                    <td className="py-3.5 px-5 text-neutral-300">{row.language}</td>
                    <td className="py-3.5 px-5 text-[#D4AF37] font-semibold">{row.status}</td>
                    <td className="py-3.5 px-5 text-right font-mono-nums text-neutral-300">
                      {row.bookingsCount}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono-nums text-neutral-300">
                      {row.tickets}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono-nums font-bold text-[#D4AF37]">
                      ₹{row.revenue.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Admin Profile & Theater Settings */}
      {activeSubTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Admin Account Card */}
          <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#19090f] border border-[#D4AF37]/40 flex items-center justify-center">
                <User className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <div>
                <h3 className="font-serif-brand text-base font-bold text-white">
                  {adminProfile.fullName}
                </h3>
                <p className="text-xs text-[#D4AF37]">{adminProfile.role}</p>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#3A0715] text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-400">Admin Email</span>
                <span className="text-white font-mono-nums">{adminProfile.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Auth Mode</span>
                <span className="text-neutral-200">
                  {isPreviewMode ? 'Local Preview Mode' : 'Supabase Auth + RLS'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400 inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5" /> Database
                </span>
                <span
                  className={`font-semibold ${
                    supabaseStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {supabaseStatus === 'connected'
                    ? 'Connected'
                    : supabaseStatus === 'schema_missing'
                    ? 'Schema Needed'
                    : 'Env Vars Needed'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Checkout Mode
                </span>
                <span className="text-neutral-300">Demo Payment</span>
              </div>
            </div>
          </div>

          {/* Theater Configuration Form */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-[#0e070a] border border-[#3A0715] rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#3A0715] pb-4">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-serif-brand text-base font-bold text-white">
                  Theater Profile & Pricing Rules
                </h3>
              </div>
              {saveMessage && (
                <span className="text-xs text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {saveMessage}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Theater Name
                </label>
                <input
                  type="text"
                  value={formSettings.theaterName}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, theaterName: e.target.value })
                  }
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Contact Phone / WhatsApp
                </label>
                <input
                  type="text"
                  value={formSettings.phone}
                  onChange={(e) => setFormSettings({ ...formSettings, phone: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white font-mono-nums focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Tagline
                </label>
                <input
                  type="text"
                  value={formSettings.tagline}
                  onChange={(e) => setFormSettings({ ...formSettings, tagline: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Support Email
                </label>
                <input
                  type="email"
                  value={formSettings.email}
                  onChange={(e) => setFormSettings({ ...formSettings, email: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Location Address
                </label>
                <input
                  type="text"
                  value={formSettings.address}
                  onChange={(e) => setFormSettings({ ...formSettings, address: e.target.value })}
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  Convenience Fee / Ticket (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formSettings.convenienceFeePerTicket}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      convenienceFeePerTicket: Number(e.target.value)
                    })
                  }
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white font-mono-nums focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-400 uppercase tracking-wider mb-1.5 font-semibold">
                  GST Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={formSettings.gstRatePercent}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      gstRatePercent: Number(e.target.value)
                    })
                  }
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white font-mono-nums focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#D4AF37] via-[#E2C35D] to-[#AA820A] text-black font-extrabold text-xs uppercase tracking-wider rounded-lg shadow-[0_4px_16px_rgba(212,175,55,0.3)] cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Theater Settings'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
