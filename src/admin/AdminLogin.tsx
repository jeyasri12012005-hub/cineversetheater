import React, { useState } from 'react';
import {
  Film,
  Lock,
  Mail,
  ShieldAlert,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Check,
  CheckCircle2,
  Database,
  ArrowRight
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AdminProfile } from '../types';
import schemaSql from '../../supabase/schema.sql?raw';

interface AdminLoginProps {
  onLoginSuccess: (admin: AdminProfile, isPreviewMode?: boolean) => void;
  onBackToPublic: () => void;
}

type AuthMode = 'signin' | 'reset';

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess, onBackToPublic }) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [pendingAdminSql, setPendingAdminSql] = useState<string | null>(null);
  const [verifiedAuthUser, setVerifiedAuthUser] = useState<AdminProfile | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setPendingAdminSql(null);
    setVerifiedAuthUser(null);
    setCopiedSql(false);
  };

  const buildAdminInsertSql = (userId: string, userEmail: string, name: string) =>
    `INSERT INTO public.admin_users (id, email, full_name, role)\nVALUES ('${userId}', '${userEmail}', '${name.replace(/'/g, "''") || 'Cineverse Admin'}', 'Super Admin')\nON CONFLICT (id) DO NOTHING;`;

  const handleCopySql = async () => {
    if (!pendingAdminSql) return;
    try {
      await navigator.clipboard.writeText(pendingAdminSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMsg('Please enter your administrator email address.');
      return;
    }

    if (mode !== 'reset' && !password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      setErrorMsg(
        'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are not configured yet. Set them in .env or use Local Preview Mode below.'
      );
      return;
    }

    setIsLoading(true);
    try {
      if (mode === 'reset') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/admin`
        });
        if (resetError) {
          setErrorMsg(resetError.message);
        } else {
          setInfoMsg(
            `Password reset email sent to ${cleanEmail}. Check your inbox (and spam folder) to set a new password.`
          );
        }
        setIsLoading(false);
        return;
      }

      // Sign In via Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (authError || !authData.user) {
        const rawMessage = authError?.message || 'Invalid login credentials.';
        if (rawMessage.toLowerCase().includes('invalid login credentials')) {
          setErrorMsg(
            `Invalid email or password for "${cleanEmail}". Please verify your email spelling and password, or use "Forgot password?" below.`
          );
        } else if (rawMessage.toLowerCase().includes('email not confirmed')) {
          setErrorMsg(
            'Your email address is not confirmed yet. Check your inbox or confirm this user in Supabase Dashboard -> Authentication -> Users.'
          );
        } else {
          setErrorMsg(rawMessage);
        }
        setIsLoading(false);
        return;
      }

      const authEmail = authData.user.email || cleanEmail;
      const derivedName = authEmail.split('@')[0] || 'Cineverse Admin';

      // Verify authorized administrator in public.admin_users
      const { data: adminRow, error: adminError } = await supabase
        .from('admin_users')
        .select('id, email, full_name, role, created_at')
        .eq('id', authData.user.id)
        .maybeSingle();

      // If schema.sql hasn't been executed in Supabase yet (42P01 / PGRST205 / schema cache),
      // the user already passed real Supabase Auth verification — let them open Admin Panel
      // while providing the 1-click full setup SQL (tables + their admin user).
      if (adminError && isMissingTableError(adminError)) {
        const fullSetupSql = `${schemaSql.trim()}\n\n${buildAdminInsertSql(
          authData.user.id,
          authEmail,
          derivedName
        )}\nNOTIFY pgrst, 'reload schema';`;

        setPendingAdminSql(fullSetupSql);
        setVerifiedAuthUser({
          id: authData.user.id,
          email: authEmail,
          fullName: derivedName.charAt(0).toUpperCase() + derivedName.slice(1),
          role: 'Super Admin'
        });
        setInfoMsg(
          `Supabase Auth login succeeded for ${authEmail}, but the database tables (public.admin_users) have not been created yet. You can open the Admin Panel now, and copy/run the setup SQL below in Supabase SQL Editor to enable full cloud sync.`
        );
        setIsLoading(false);
        return;
      }

      if (adminError) {
        await supabase.auth.signOut();
        setErrorMsg(`Authorization check failed: ${adminError.message}`);
        setIsLoading(false);
        return;
      }

      if (!adminRow) {
        const sql = buildAdminInsertSql(authData.user.id, authEmail, derivedName);
        await supabase.auth.signOut();
        setPendingAdminSql(sql);
        setErrorMsg(
          'Your credentials are valid, but this user is not yet listed in public.admin_users. Run the SQL snippet below in Supabase SQL Editor and sign in again.'
        );
        setIsLoading(false);
        return;
      }

      onLoginSuccess(
        {
          id: adminRow.id,
          email: adminRow.email,
          fullName: adminRow.full_name,
          role: adminRow.role,
          createdAt: adminRow.created_at
        },
        false
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error during authentication.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnterPreviewMode = () => {
    if (isSupabaseConfigured) return;
    onLoginSuccess(
      {
        id: 'preview-admin',
        email: 'admin@cineverse.in',
        fullName: 'Cineverse Admin (Local Preview)',
        role: 'Super Admin'
      },
      true
    );
  };

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col justify-between p-4 sm:p-6">
      {/* Top Return Bar */}
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between pt-2">
        <button
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-400 hover:text-[#D4AF37] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Public Website</span>
        </button>

        <span className="text-[11px] font-mono-nums text-neutral-500">
          ROUTE: /admin
        </span>
      </div>

      {/* Centered Login Card */}
      <div className="max-w-md w-full mx-auto my-8">
        <div className="bg-[#0e070a] border border-[#3A0715] rounded-2xl p-8 shadow-[0_20px_60px_rgba(58,7,21,0.5)]">
          {/* Brand Header */}
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#3A0715] to-[#080808] border border-[#D4AF37]/60 flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(212,175,55,0.2)]">
              <Film className="w-7 h-7 text-[#D4AF37]" />
            </div>
            <h1 className="font-serif-brand text-2xl font-black tracking-wider text-white">
              CINEVERSE ADMIN
            </h1>
            <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mt-1">
              Theater Management Portal
            </p>
          </div>

          {/* Supabase Config Notice (only shown when .env keys are not yet configured) */}
          {!isSupabaseConfigured && (
            <div className="mb-6 bg-amber-950/30 border border-[#D4AF37]/40 rounded-xl p-4 text-xs text-amber-200/90 space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#D4AF37]">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Supabase Configuration Pending</span>
              </div>
              <p className="text-neutral-300 leading-relaxed">
                Add <code className="text-[#D4AF37]">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-[#D4AF37]">VITE_SUPABASE_ANON_KEY</code> to your environment and execute{' '}
                <code className="text-[#D4AF37]">supabase/schema.sql</code> for live database authentication.
              </p>
            </div>
          )}

          {/* Info Alert */}
          {infoMsg && (
            <div className="mb-5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3.5 text-xs text-emerald-200 flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Error Alert */}
          {errorMsg && (
            <div className="mb-5 bg-red-950/50 border border-red-500/50 rounded-xl p-3.5 text-xs text-red-200 flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Setup SQL + Immediate Entry when verified Supabase Auth user hits missing tables */}
          {verifiedAuthUser && (
            <div className="mb-6 space-y-3">
              <button
                type="button"
                onClick={() => onLoginSuccess(verifiedAuthUser, true)}
                className="w-full py-3.5 bg-gradient-to-r from-[#D4AF37] via-[#E2C35D] to-[#AA820A] text-black font-extrabold text-xs tracking-widest uppercase rounded-lg shadow-[0_4px_20px_rgba(212,175,55,0.35)] hover:shadow-[0_6px_25px_rgba(212,175,55,0.55)] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Open Admin Dashboard Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {pendingAdminSql && (
                <div className="bg-[#150a0f] border border-[#D4AF37]/40 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#D4AF37] uppercase tracking-wider">
                    <span className="inline-flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5" />
                      Complete Setup SQL
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#3A0715] hover:bg-[#520a1e] text-[#D4AF37] cursor-pointer"
                    >
                      {copiedSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedSql ? 'Copied SQL' : 'Copy Full SQL'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Click <strong>Copy Full SQL</strong>, paste into <strong>Supabase Dashboard → SQL Editor</strong>, and click <strong>Run</strong> to create all tables and permanently authorize your account.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SQL Helper for existing tables where user is not yet in admin_users */}
          {!verifiedAuthUser && pendingAdminSql && (
            <div className="mb-5 bg-[#150a0f] border border-[#D4AF37]/40 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#D4AF37] uppercase tracking-wider">
                <span>Run in Supabase SQL Editor</span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#3A0715] hover:bg-[#520a1e] text-[#D4AF37] cursor-pointer"
                >
                  {copiedSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSql ? 'Copied' : 'Copy SQL'}</span>
                </button>
              </div>
              <pre className="text-[11px] font-mono-nums text-neutral-200 overflow-x-auto whitespace-pre-wrap break-all bg-black/50 p-2.5 rounded border border-[#3A0715]">
                {pendingAdminSql}
              </pre>
            </div>
          )}

          {/* Login / Reset Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                Administrator Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="anushiya@cineverse.com"
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg py-3 pl-10 pr-4 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Password
                  </label>
                  {isSupabaseConfigured && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        resetMessages();
                      }}
                      className="text-[11px] text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg py-3 pl-10 pr-10 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-[#D4AF37] via-[#E2C35D] to-[#AA820A] text-black font-extrabold text-xs tracking-widest uppercase rounded-lg shadow-[0_4px_20px_rgba(212,175,55,0.35)] hover:shadow-[0_6px_25px_rgba(212,175,55,0.55)] transition-all cursor-pointer disabled:opacity-60"
            >
              {isLoading
                ? 'Verifying Credentials...'
                : mode === 'reset'
                ? 'Send Password Reset Email'
                : 'Sign In to Admin Panel'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  resetMessages();
                }}
                className="w-full py-2 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {/* Local Preview Mode (strictly only available when Supabase env vars are NOT configured) */}
          {!isSupabaseConfigured && (
            <div className="mt-6 pt-5 border-t border-[#3A0715]/80 text-center space-y-2.5">
              <p className="text-[11px] text-neutral-400">
                Want to test the Admin Panel UI before connecting Supabase?
              </p>
              <button
                type="button"
                onClick={handleEnterPreviewMode}
                className="w-full py-2.5 px-4 bg-[#19090f] hover:bg-[#3A0715] text-[#D4AF37] border border-[#D4AF37]/40 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Enter Local Preview Mode
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Footer Note */}
      <div className="text-center text-xs text-neutral-500 pb-4">
        CINEVERSE THEATER · South Veli, Madurai – 625001 · Protected Admin Route
      </div>
    </div>
  );
};
