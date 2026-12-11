import { KeyRound, ShieldAlert, UserCheck, UserMinus, UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { api, type AdminAccount, type AuditLogItem } from '../lib/api';
import { formatISTDateTime } from '../shared/validation';

interface AdminStaffPageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

export function AdminStaffPage({
  account,
  onLogout,
  onAccountUpdated,
}: AdminStaffPageProps) {
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetting, setResetting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDirectory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getStaffDirectory();
      setAccounts(res.accounts);
      setAuditLogs(res.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (account.role === 'super_admin') {
      void loadDirectory();
    } else {
      setLoading(false);
    }
  }, [account.role]);

  if (account.role !== 'super_admin') {
    return (
      <AdminLayout
        account={account}
        onLogout={onLogout}
        onAccountUpdated={onAccountUpdated}
        title="Staff Access Control"
      >
        <div className="max-w-lg bg-white border border-rose-200 rounded-2xl p-6 space-y-2">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-base">
            <ShieldAlert className="w-5 h-5" />
            <span>Access Denied — Super Admin Only</span>
          </div>
          <p className="text-sm text-slate-600">
            Only the Super Admin account can provision staff desks, reset temporary passwords, or view full staff audit logs.
          </p>
        </div>
      </AdminLayout>
    );
  }

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setCreating(true);
    try {
      const res = await api.createStaff({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        tempPassword,
        email: email.trim() || undefined,
      });
      setFeedback(
        `Created Staff account "${res.account.username}". They will be prompted to set a personal password on first sign-in.`
      );
      setFullName('');
      setUsername('');
      setEmail('');
      setTempPassword('');
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create staff account.');
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setError(null);
    try {
      await api.resetStaffPassword(resetTarget.id, resetPasswordVal);
      setFeedback(
        `Reset password and revoked active sessions for "${resetTarget.username}".`
      );
      setResetTarget(null);
      setResetPasswordVal('');
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset staff password.');
    } finally {
      setResetting(false);
    }
  };

  const handleToggleStatus = async (target: AdminAccount) => {
    setError(null);
    setFeedback(null);
    try {
      await api.setStaffStatus(target.id, !target.isActive);
      setFeedback(
        `${target.username} has been ${!target.isActive ? 'reactivated' : 'deactivated (active sessions revoked)'}.`
      );
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update staff status.');
    }
  };

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Staff Accounts & Audit Trail"
      subtitle="Super Admin controls for volunteer desk provisioning, password resets, and session revocation."
    >
      <div className="space-y-6">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm">
            {error}
          </div>
        )}
        {feedback && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-medium">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create Staff Form */}
          <form
            onSubmit={handleCreateStaff}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                <span>Create Staff Account</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Provisions a Desk Staff account with mandatory first-login password update.
              </p>
            </div>

            <div>
              <label htmlFor="staff-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="staff-fullname"
                type="text"
                required
                placeholder="e.g., Volunteer Desk 1"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="staff-username" className="block text-xs font-semibold text-slate-700 mb-1">
                Username <span className="text-rose-600">*</span>
              </label>
              <input
                id="staff-username"
                type="text"
                required
                placeholder="e.g., desk1"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="staff-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Google Email (optional, for Google Sign-In)
              </label>
              <input
                id="staff-email"
                type="email"
                placeholder="volunteer@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="staff-temp-pw" className="block text-xs font-semibold text-slate-700 mb-1">
                Temporary Password (min 8 characters) <span className="text-rose-600">*</span>
              </label>
              <input
                id="staff-temp-pw"
                type="password"
                required
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {creating ? 'Creating Account...' : 'Create Staff'}
            </button>
          </form>

          {/* Directory Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Authorized Accounts</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        Loading accounts...
                      </td>
                    </tr>
                  ) : (
                    accounts.map((acc) => (
                      <tr key={acc.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{acc.fullName}</div>
                          <div className="text-xs text-slate-500">
                            {acc.username}
                            {acc.email ? ` · ${acc.email}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                          {acc.role === 'super_admin' ? 'Super Admin' : 'Desk Staff'}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className={`font-semibold ${acc.isActive ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {acc.isActive ? 'Active' : 'Deactivated'}
                          </span>
                          {acc.mustChangePassword && (
                            <div className="text-[11px] text-amber-700">Password reset pending</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {acc.role === 'staff' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(acc);
                                  setResetPasswordVal('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Reset</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(acc)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                                  acc.isActive
                                    ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {acc.isActive ? (
                                  <>
                                    <UserMinus className="w-3.5 h-3.5" />
                                    <span>Deactivate</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>Reactivate</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Audit Trail */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Administrative & Attendance Audit Log</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Timestamp (IST)</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No audit entries logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatISTDateTime(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {log.actorUsername}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{log.action}</td>
                      <td className="py-2.5 px-4 text-slate-700">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Reset Staff Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Reset Password · {resetTarget.username}</h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Setting a new temporary password immediately revokes any active sessions for {resetTarget.username}.
            </p>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <input
                type="password"
                required
                placeholder="New temporary password (min 8 characters)"
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                >
                  {resetting ? 'Resetting...' : 'Confirm Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
