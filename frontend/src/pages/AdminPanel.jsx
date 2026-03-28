// src/pages/AdminPanel.jsx
import { useState, useEffect, useCallback } from 'react';
import {
  Shield, Users, Mail, Activity, LogOut, Trash2, Ban,
  CheckCircle, Crown, RefreshCw, Search, ChevronLeft,
  ChevronRight, Key, X, AlertTriangle, Zap
} from 'lucide-react';
import api from '../utils/api';
import useStore from '../store/useStore';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'users',     label: 'Users',     icon: Users },
  { id: 'messages',  label: 'Messages',  icon: Mail },
  { id: 'sessions',  label: 'Sessions',  icon: Shield },
];

// ─── helpers ────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, color = 'brand' }) {
  const colors = {
    brand:  'bg-brand-600/20 text-brand-300',
    green:  'bg-green-500/20 text-green-300',
    yellow: 'bg-yellow-500/20 text-yellow-300',
    red:    'bg-red-500/20 text-red-300',
  };
  return (
    <div className="glass rounded-2xl p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors[color]}`}>
        <Icon size={22} />
      </div>
      <div>
        <div className="text-2xl font-bold text-white">{value ?? '—'}</div>
        <div className="text-xs text-white/40 mt-0.5">{label}</div>
      </div>
    </div>
  );
}

function Badge({ children, color = 'default' }) {
  const c = {
    default: 'bg-white/10 text-white/60',
    green:   'bg-green-500/20 text-green-300',
    red:     'bg-red-500/20 text-red-300',
    yellow:  'bg-yellow-500/20 text-yellow-300',
    brand:   'bg-brand-600/20 text-brand-300',
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c[color]}`}>{children}</span>
  );
}

// ─── Reset Password Modal ────────────────────────────────────────
function ResetPasswordModal({ user, onClose }) {
  const [pw, setPw] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleReset() {
    if (pw.length < 8) return toast.error('Min 8 characters');
    setSaving(true);
    try {
      await api.request(`/admin/users/${user.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: pw }),
      });
      toast.success(`Password reset for ${user.username}`);
      onClose();
    } catch (err) { toast.error(err.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-surface-900 border border-white/10 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold">Reset Password</h3>
          <button onClick={onClose} className="text-white/40 hover:text-white"><X size={18} /></button>
        </div>
        <p className="text-white/50 text-sm mb-4">
          Set a new password for <strong className="text-white">{user.username}</strong>. Their active sessions will be revoked.
        </p>
        <input className="input mb-4" type="password" placeholder="New password (min 8 chars)"
          value={pw} onChange={e => setPw(e.target.value)} />
        <button onClick={handleReset} disabled={saving}
          className="btn-primary w-full justify-center disabled:opacity-50">
          <Key size={15} /> {saving ? 'Saving…' : 'Reset Password'}
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────
export default function AdminPanel() {
  const { user, logout } = useStore();
  const [activeTab, setActiveTab] = useState('dashboard');

  // Dashboard
  const [stats, setStats] = useState(null);

  // Users
  const [users, setUsers]         = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage]   = useState(1);
  const [userTotal, setUserTotal] = useState(0);
  const [resetTarget, setResetTarget] = useState(null);

  // Messages
  const [messages, setMessages]   = useState([]);
  const [msgPage, setMsgPage]     = useState(1);
  const [msgTotal, setMsgTotal]   = useState(0);

  // Sessions
  const [sessions, setSessions]   = useState([]);

  const [loading, setLoading]     = useState(false);

  // ── loaders ──
  const loadStats = useCallback(async () => {
    try { setStats(await api.request('/admin/stats')); } catch {}
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.request(`/admin/users?page=${userPage}&limit=15${userSearch ? `&search=${encodeURIComponent(userSearch)}` : ''}`);
      setUsers(data.users);
      setUserTotal(data.pagination.total);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }, [userPage, userSearch]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.request(`/admin/messages?page=${msgPage}&limit=20`);
      setMessages(data.messages);
      setMsgTotal(data.pagination.total);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }, [msgPage]);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.request('/admin/sessions');
      setSessions(data.sessions);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadStats(); }, []);
  useEffect(() => { if (activeTab === 'users')    loadUsers(); },    [activeTab, loadUsers]);
  useEffect(() => { if (activeTab === 'messages') loadMessages(); }, [activeTab, loadMessages]);
  useEffect(() => { if (activeTab === 'sessions') loadSessions(); }, [activeTab, loadSessions]);

  // ── user actions ──
  async function toggleActive(u) {
    try {
      await api.request(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ is_active: !u.is_active }) });
      toast.success(u.is_active ? 'User deactivated' : 'User activated');
      loadUsers(); loadStats();
    } catch (err) { toast.error(err.message); }
  }

  async function toggleAdmin(u) {
    try {
      await api.request(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ is_admin: !u.is_admin }) });
      toast.success(u.is_admin ? 'Admin removed' : 'Admin granted');
      loadUsers();
    } catch (err) { toast.error(err.message); }
  }

  async function deleteUser(u) {
    if (!confirm(`Delete user "${u.username}"? This permanently deletes all their emails.`)) return;
    try {
      await api.request(`/admin/users/${u.id}`, { method: 'DELETE' });
      toast.success('User deleted');
      loadUsers(); loadStats();
    } catch (err) { toast.error(err.message); }
  }

  async function deleteMessage(id) {
    if (!confirm('Permanently delete this message?')) return;
    try {
      await api.request(`/admin/messages/${id}`, { method: 'DELETE' });
      toast.success('Message deleted');
      loadMessages(); loadStats();
    } catch (err) { toast.error(err.message); }
  }

  async function revokeSession(id) {
    try {
      await api.request(`/admin/sessions/${id}`, { method: 'DELETE' });
      toast.success('Session revoked');
      loadSessions(); loadStats();
    } catch (err) { toast.error(err.message); }
  }

  async function handleLogout() {
    await logout();
    window.location.href = '/login';
  }

  // ── render ──
  return (
    <div className="h-screen flex bg-surface-950 text-white overflow-hidden">

      {/* Sidebar */}
      <div className="w-56 flex flex-col border-r border-white/10 bg-surface-900/40 shrink-0">
        <div className="px-5 py-5 flex items-center gap-2.5 border-b border-white/10">
          <div className="w-7 h-7 bg-red-500/80 rounded-lg flex items-center justify-center">
            <Shield size={15} />
          </div>
          <span className="font-bold text-lg tracking-tight">Admin</span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all ${
                activeTab === id ? 'bg-brand-600/20 text-brand-300' : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3 space-y-1">
          <a href="/" className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white/50 hover:text-white hover:bg-white/5 transition-all">
            <Zap size={15} /> Back to Mail
          </a>
          <button onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-red-400/70 hover:text-red-400 hover:bg-red-500/10 transition-all">
            <LogOut size={15} /> Sign out
          </button>
        </div>

        <div className="px-4 py-3 border-t border-white/10">
          <div className="text-xs text-white/30">Logged in as</div>
          <div className="text-sm text-white/70 font-medium truncate">{user?.username}</div>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Top bar */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
          <h1 className="text-lg font-semibold text-white">
            {TABS.find(t => t.id === activeTab)?.label}
          </h1>
          <button onClick={() => { loadStats(); if (activeTab === 'users') loadUsers(); if (activeTab === 'messages') loadMessages(); if (activeTab === 'sessions') loadSessions(); }}
            className="btn-ghost text-sm">
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">

          {/* ── DASHBOARD ── */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard label="Total Users"      value={stats?.totalUsers}      icon={Users}    color="brand" />
                <StatCard label="Active Users"     value={stats?.activeUsers}     icon={CheckCircle} color="green" />
                <StatCard label="Admin Users"      value={stats?.adminUsers}      icon={Crown}    color="yellow" />
                <StatCard label="Total Messages"   value={stats?.totalMessages}   icon={Mail}     color="brand" />
                <StatCard label="Messages Today"   value={stats?.todayMessages}   icon={Mail}     color="green" />
                <StatCard label="Active Sessions"  value={stats?.activeSessions}  icon={Activity} color="yellow" />
              </div>

              <div className="glass rounded-2xl p-5">
                <h2 className="text-white font-medium mb-3">Quick Actions</h2>
                <div className="flex flex-wrap gap-3">
                  <button onClick={() => setActiveTab('users')}   className="btn-ghost text-sm"><Users size={14} /> Manage Users</button>
                  <button onClick={() => setActiveTab('sessions')} className="btn-ghost text-sm"><Shield size={14} /> View Sessions</button>
                  <button onClick={() => setActiveTab('messages')} className="btn-ghost text-sm"><Mail size={14} /> Browse Messages</button>
                </div>
              </div>
            </div>
          )}

          {/* ── USERS ── */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
                  <input className="input pl-8 py-2 text-sm" placeholder="Search users…"
                    value={userSearch} onChange={e => { setUserSearch(e.target.value); setUserPage(1); }} />
                </div>
                <span className="text-sm text-white/40">{userTotal} users</span>
              </div>

              <div className="glass rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-white/40 text-xs uppercase">
                      <th className="px-4 py-3 text-left">User</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-left">Messages</th>
                      <th className="px-4 py-3 text-left">Joined</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-white/30">Loading…</td></tr>
                    ) : users.map(u => (
                      <tr key={u.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{u.display_name || u.username}</div>
                          <div className="text-xs text-white/40">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge color={u.is_active ? 'green' : 'red'}>{u.is_active ? 'Active' : 'Disabled'}</Badge>
                            {u.is_admin && <Badge color="yellow">Admin</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-white/60">{u.message_count}</td>
                        <td className="px-4 py-3 text-white/40 text-xs">{new Date(u.created_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button title={u.is_active ? 'Disable user' : 'Enable user'}
                              onClick={() => toggleActive(u)}
                              className={`p-1.5 rounded-lg transition-colors ${u.is_active ? 'text-yellow-400/60 hover:text-yellow-400 hover:bg-yellow-500/10' : 'text-green-400/60 hover:text-green-400 hover:bg-green-500/10'}`}>
                              {u.is_active ? <Ban size={14} /> : <CheckCircle size={14} />}
                            </button>
                            <button title={u.is_admin ? 'Remove admin' : 'Make admin'}
                              onClick={() => toggleAdmin(u)}
                              disabled={u.id === user?.id}
                              className="p-1.5 rounded-lg text-brand-400/60 hover:text-brand-300 hover:bg-brand-500/10 transition-colors disabled:opacity-30">
                              <Crown size={14} />
                            </button>
                            <button title="Reset password"
                              onClick={() => setResetTarget(u)}
                              className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors">
                              <Key size={14} />
                            </button>
                            <button title="Delete user"
                              onClick={() => deleteUser(u)}
                              disabled={u.id === user?.id}
                              className="p-1.5 rounded-lg text-red-400/60 hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-30">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {userTotal > 15 && (
                <div className="flex items-center justify-center gap-2">
                  <button disabled={userPage === 1} onClick={() => setUserPage(p => p - 1)}
                    className="btn-ghost disabled:opacity-30"><ChevronLeft size={16} /></button>
                  <span className="text-sm text-white/50">Page {userPage} of {Math.ceil(userTotal / 15)}</span>
                  <button disabled={userPage >= Math.ceil(userTotal / 15)} onClick={() => setUserPage(p => p + 1)}
                    className="btn-ghost disabled:opacity-30"><ChevronRight size={16} /></button>
                </div>
              )}
            </div>
          )}

          {/* ── MESSAGES ── */}
          {activeTab === 'messages' && (
            <div className="space-y-4">
              <span className="text-sm text-white/40">{msgTotal} total messages</span>
              <div className="glass rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-white/40 text-xs uppercase">
                      <th className="px-4 py-3 text-left">Owner</th>
                      <th className="px-4 py-3 text-left">Subject</th>
                      <th className="px-4 py-3 text-left">From</th>
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-white/30">Loading…</td></tr>
                    ) : messages.map(m => (
                      <tr key={m.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-white/60 text-xs">{m.username}</td>
                        <td className="px-4 py-3">
                          <div className="text-white/80 truncate max-w-[200px]">{m.subject || '(no subject)'}</div>
                          {m.is_spam === 1 && <Badge color="red">Spam</Badge>}
                        </td>
                        <td className="px-4 py-3 text-white/50 text-xs truncate max-w-[160px]">{m.from_address}</td>
                        <td className="px-4 py-3 text-white/40 text-xs">{new Date(m.received_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => deleteMessage(m.id)}
                            className="p-1.5 rounded-lg text-red-400/60 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {msgTotal > 20 && (
                <div className="flex items-center justify-center gap-2">
                  <button disabled={msgPage === 1} onClick={() => setMsgPage(p => p - 1)}
                    className="btn-ghost disabled:opacity-30"><ChevronLeft size={16} /></button>
                  <span className="text-sm text-white/50">Page {msgPage} of {Math.ceil(msgTotal / 20)}</span>
                  <button disabled={msgPage >= Math.ceil(msgTotal / 20)} onClick={() => setMsgPage(p => p + 1)}
                    className="btn-ghost disabled:opacity-30"><ChevronRight size={16} /></button>
                </div>
              )}
            </div>
          )}

          {/* ── SESSIONS ── */}
          {activeTab === 'sessions' && (
            <div className="space-y-4">
              <span className="text-sm text-white/40">{sessions.length} active sessions</span>
              <div className="glass rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-white/40 text-xs uppercase">
                      <th className="px-4 py-3 text-left">User</th>
                      <th className="px-4 py-3 text-left">IP Address</th>
                      <th className="px-4 py-3 text-left">Created</th>
                      <th className="px-4 py-3 text-left">Expires</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-white/30">Loading…</td></tr>
                    ) : sessions.map(s => (
                      <tr key={s.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3">
                          <div className="text-white font-medium">{s.username}</div>
                          <div className="text-xs text-white/40">{s.email}</div>
                        </td>
                        <td className="px-4 py-3 text-white/60 font-mono text-xs">{s.ip_address || '—'}</td>
                        <td className="px-4 py-3 text-white/40 text-xs">{new Date(s.created_at).toLocaleString()}</td>
                        <td className="px-4 py-3 text-white/40 text-xs">{new Date(s.expires_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => revokeSession(s.id)}
                            className="p-1.5 rounded-lg text-red-400/60 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                            title="Revoke session">
                            <X size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      {resetTarget && <ResetPasswordModal user={resetTarget} onClose={() => { setResetTarget(null); loadUsers(); }} />}
    </div>
  );
}
