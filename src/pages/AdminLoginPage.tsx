import { KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { PublicHeader } from '../components/PublicHeader';
import { signInWithGooglePopup } from '../firebase';
import { api, setAdminToken, type AdminAccount } from '../lib/api';
import { navigate } from '../lib/router';

interface AdminLoginPageProps {
  currentAccount: AdminAccount | null;
  onAuthenticated: (account: AdminAccount) => void;
}

export function AdminLoginPage({ currentAccount, onAuthenticated }: AdminLoginPageProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [hasSuperAdmin, setHasSuperAdmin] = useState(true);
  const [emailHint, setEmailHint] = useState('');

  // Setup state
  const [setupFullName, setSetupFullName] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Mandatory first-login password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (currentAccount && !currentAccount.mustChangePassword) {
      navigate('/admin', { replace: true });
      return;
    }

    let active = true;
    api
      .getAuthStatus()
      .then((res) => {
        if (active) {
          setHasSuperAdmin(res.hasSuperAdmin);
          setEmailHint(res.superAdminEmailHint);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to reach authentication server.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentAccount]);

  const handleClaimWithCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.setupSuperAdmin({
        fullName: setupFullName.trim(),
        username: setupUsername.trim(),
        password: setupPassword,
      });
      setAdminToken(res.token);
      onAuthenticated(res.account);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim Super Admin account.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async (isInitialClaim: boolean) => {
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithGooglePopup();
      const idToken = await cred.user.getIdToken();
      const res = isInitialClaim
        ? await api.setupSuperAdmin({ idToken })
        : await api.loginWithFirebase(idToken);
      setAdminToken(res.token);
      onAuthenticated(res.account);
      if (!res.account.mustChangePassword) {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.loginWithPassword({ username: username.trim(), password });
      setAdminToken(res.token);
      onAuthenticated(res.account);
      if (!res.account.mustChangePassword) {
        navigate('/admin', { replace: true });
      } else {
        setCurrentPassword(password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid login credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleMandatoryPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.changeOwnPassword({ currentPassword, newPassword });
      onAuthenticated(res.account);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <PublicHeader />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <BrandMark subtitle="Conference Admin Desk" />
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
          </div>

          {statusLoading && (
            <div className="py-6 text-center text-sm text-slate-600">Checking desk access status...</div>
          )}

          {!statusLoading && currentAccount?.mustChangePassword && (
            <form onSubmit={handleMandatoryPasswordChange} className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  <span>Password Change Required</span>
                </div>
                <p>
                  Welcome, <strong>{currentAccount.fullName}</strong>. Set a personal password before accessing check-in and registration desks.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {error && <div className="text-sm text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {busy ? 'Updating Password...' : 'Update Password & Continue'}
              </button>
            </form>
          )}

          {!statusLoading && !currentAccount && !hasSuperAdmin && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Claim Initial Super Admin Account
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  First-run setup for SSF Mannancherry Conference. Provision the single Super Admin account to manage staff and conference operations.
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleAuth(true)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-center gap-2 transition-colors"
              >
                <span>Claim via Google ({emailHint})</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-xs font-medium text-slate-400">or create local credentials</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleClaimWithCredentials} className="space-y-3.5">
                <div>
                  <label htmlFor="claim-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="claim-fullname"
                    type="text"
                    required
                    placeholder="e.g., Adithyan R"
                    value={setupFullName}
                    onChange={(e) => setSetupFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="claim-username" className="block text-xs font-semibold text-slate-700 mb-1">
                    Super Admin Username
                  </label>
                  <input
                    id="claim-username"
                    type="text"
                    required
                    placeholder="e.g., superadmin"
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="claim-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (min 8 characters)
                  </label>
                  <input
                    id="claim-password"
                    type="password"
                    required
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {error && <div className="text-sm text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{error}</div>}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? 'Creating Super Admin...' : 'Claim Super Admin Account'}
                </button>
              </form>
            </div>
          )}

          {!statusLoading && !currentAccount && hasSuperAdmin && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">Admin & Desk Staff Sign In</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Authorized organizers and volunteer desk staff only.
                </p>
              </div>

              <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                <div>
                  <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1">
                    Username or Email
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    required
                    placeholder="Enter username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {error && <div className="text-sm text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{error}</div>}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? 'Signing In...' : 'Sign In'}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-xs font-medium text-slate-400">or</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleAuth(false)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-center gap-2 transition-colors"
              >
                <span>Sign In with Google</span>
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
