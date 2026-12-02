import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Film,
  CalendarClock,
  Armchair,
  Ticket,
  CreditCard,
  BarChart3,
  LogOut,
  ExternalLink,
  RefreshCw,
  Menu,
  X,
  Database,
  Copy,
  Check
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import schemaSql from '../../supabase/schema.sql?raw';
import { AdminProfile } from '../types';
import { useCineverseData } from '../context/CineverseDataContext';
import { AdminLogin } from './AdminLogin';
import { AdminDashboard } from './AdminDashboard';
import { MovieManagement } from './MovieManagement';
import { ShowManagement } from './ShowManagement';
import { SeatManagement } from './SeatManagement';
import { BookingManagement } from './BookingManagement';
import { PaymentManagement } from './PaymentManagement';
import { ReportsAndSettings } from './ReportsAndSettings';

type AdminTab = 'dashboard' | 'movies' | 'shows' | 'seats' | 'bookings' | 'payments' | 'reports';

interface AdminAppProps {
  onNavigatePublic: () => void;
}

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'shows', label: 'Shows', icon: CalendarClock },
  { id: 'seats', label: 'Seat Layout', icon: Armchair },
  { id: 'bookings', label: 'Bookings', icon: Ticket },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports & Settings', icon: BarChart3 }
];

export const AdminApp: React.FC<AdminAppProps> = ({ onNavigatePublic }) => {
  const { refreshAllData, isLoadingData, supabaseStatus } = useCineverseData();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [adminUser, setAdminUser] = useState<AdminProfile | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured);
  const [copiedSetupSql, setCopiedSetupSql] = useState(false);

  // Restore existing Supabase Admin Session if authenticated
  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) {
      setCheckingSession(false);
      return;
    }

    const client = supabase;
    let mounted = true;

    const verifySession = async () => {
      try {
        const { data } = await client.auth.getSession();
        const session = data.session;
        if (!session?.user) {
          if (mounted) {
            setAdminUser(null);
            setCheckingSession(false);
          }
          return;
        }

        const { data: adminRow, error: adminError } = await client
          .from('admin_users')
          .select('id, email, full_name, role, created_at')
          .eq('id', session.user.id)
          .maybeSingle();

        const isMissingTable =
          adminError &&
          (adminError.code === '42P01' ||
            adminError.code === 'PGRST205' ||
            (adminError.message || '').toLowerCase().includes('schema cache') ||
            (adminError.message || '').toLowerCase().includes('does not exist'));

        if (isMissingTable && mounted) {
          const authEmail = session.user.email || 'admin@cineverse.com';
          const baseName = authEmail.split('@')[0] || 'Admin';
          setAdminUser({
            id: session.user.id,
            email: authEmail,
            fullName: baseName.charAt(0).toUpperCase() + baseName.slice(1),
            role: 'Super Admin'
          });
          setIsPreviewMode(true);
          refreshAllData();
          return;
        }

        if (!adminRow) {
          await client.auth.signOut();
          if (mounted) setAdminUser(null);
        } else if (mounted) {
          setAdminUser({
            id: adminRow.id,
            email: adminRow.email,
            fullName: adminRow.full_name,
            role: adminRow.role,
            createdAt: adminRow.created_at
          });
          setIsPreviewMode(false);
          refreshAllData();
        }
      } catch {
        if (mounted) setAdminUser(null);
      } finally {
        if (mounted) setCheckingSession(false);
      }
    };

    verifySession();

    const { data: authListener } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAdminUser(null);
        setIsPreviewMode(false);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [refreshAllData]);

  const handleLogout = async () => {
    if (supabase && !isPreviewMode) {
      await supabase.auth.signOut();
    }
    setAdminUser(null);
    setIsPreviewMode(false);
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">
          Verifying Admin Session...
        </p>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <AdminLogin
        onLoginSuccess={(profile, preview = false) => {
          setAdminUser(profile);
          setIsPreviewMode(preview);
          refreshAllData();
        }}
        onBackToPublic={onNavigatePublic}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab)!;

  return (
    <div className="min-h-screen bg-[#080808] text-white flex font-sans selection:bg-[#D4AF37] selection:text-black">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0b0608] border-r border-[#3A0715]">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-[#3A0715]">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#3A0715] to-[#080808] border border-[#D4AF37]/60 flex items-center justify-center">
            <Film className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="font-serif-brand font-black text-base tracking-wider text-white leading-none">
              CINEVERSE
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#D4AF37] mt-1">
              Admin Console
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#3A0715] to-[#1d050c] text-[#D4AF37] border border-[#D4AF37]/40 shadow-sm'
                    : 'text-neutral-400 hover:text-white hover:bg-[#150a0f]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#D4AF37]' : 'text-neutral-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Admin Identity & Logout */}
        <div className="p-4 border-t border-[#3A0715] space-y-3">
          <div className="px-2">
            <div className="text-xs font-semibold text-white truncate">{adminUser.fullName}</div>
            <div className="text-[11px] text-neutral-400 truncate">{adminUser.email}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#150a0f] hover:bg-red-950/50 text-neutral-300 hover:text-red-300 border border-[#3A0715] text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0b0608] border-r border-[#3A0715] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#3A0715]">
              <span className="font-serif-brand font-black text-base text-[#D4AF37]">
                CINEVERSE ADMIN
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      isActive
                        ? 'bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/40'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#3A0715]">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#150a0f] text-red-300 border border-[#3A0715] text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#080808]/95 backdrop-blur-md border-b border-[#3A0715] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#0e070a] border border-[#3A0715] text-neutral-300 cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 block">
                CINEVERSE / ADMIN
              </span>
              <h1 className="font-serif-brand text-base sm:text-lg font-bold text-white truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Sync Status */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono-nums text-neutral-400 pr-2 border-r border-[#3A0715]">
              <Database
                className={`w-3.5 h-3.5 ${
                  supabaseStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span>
                {supabaseStatus === 'connected'
                  ? 'Supabase Synced'
                  : isPreviewMode
                  ? 'Local Preview'
                  : 'Setup Pending'}
              </span>
            </div>

            <button
              onClick={() => refreshAllData()}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0e070a] hover:bg-[#19090f] text-neutral-300 border border-[#3A0715] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin text-[#D4AF37]' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              onClick={onNavigatePublic}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#19090f] hover:bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </button>
          </div>
        </header>

        {/* Active Module View */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {supabaseStatus === 'schema_missing' && (
            <div className="bg-amber-950/30 border border-[#D4AF37]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-[#D4AF37]">
                  Supabase Tables Pending — Running with Local Storage Sync
                </div>
                <p className="text-neutral-300">
                  Run <code className="text-[#D4AF37]">supabase/schema.sql</code> in your Supabase SQL Editor, then click <strong>Refresh</strong> to persist changes to Postgres.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const fullSql = `${schemaSql.trim()}\n\nINSERT INTO public.admin_users (id, email, full_name, role)\nVALUES ('${adminUser.id}', '${adminUser.email}', '${adminUser.fullName.replace(/'/g, "''")}', 'Super Admin')\nON CONFLICT (id) DO NOTHING;\nNOTIFY pgrst, 'reload schema';`;
                    await navigator.clipboard.writeText(fullSql);
                    setCopiedSetupSql(true);
                    setTimeout(() => setCopiedSetupSql(false), 2500);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3A0715] hover:bg-[#520a1e] text-[#D4AF37] border border-[#D4AF37]/40 font-bold shrink-0 cursor-pointer"
              >
                {copiedSetupSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSetupSql ? 'Copied Full SQL' : 'Copy Full Setup SQL'}</span>
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && <AdminDashboard onNavigateTab={setActiveTab} />}
          {activeTab === 'movies' && <MovieManagement />}
          {activeTab === 'shows' && <ShowManagement />}
          {activeTab === 'seats' && <SeatManagement />}
          {activeTab === 'bookings' && <BookingManagement />}
          {activeTab === 'payments' && <PaymentManagement />}
          {activeTab === 'reports' && (
            <ReportsAndSettings adminProfile={adminUser} isPreviewMode={isPreviewMode} />
          )}
        </main>
      </div>
    </div>
  );
};
