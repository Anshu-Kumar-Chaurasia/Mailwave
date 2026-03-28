// src/components/ProfileModal.jsx
import { useState } from 'react';
import { X, User, Lock, Bell, Palette, Save, Eye, EyeOff, Check } from 'lucide-react';
import useStore from '../store/useStore';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { getInitials, getAvatarColor } from '../utils/format';

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'password', label: 'Password', icon: Lock },
  { id: 'preferences', label: 'Preferences', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

export default function ProfileModal({ onClose }) {
  const { user, setUser } = useStore();
  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);

  // Profile tab state
  const [displayName, setDisplayName] = useState(user?.display_name || '');

  // Password tab state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  // Preferences state
  const settings = user?.settings || {};
  const [theme, setTheme] = useState(settings.theme || 'dark');
  const [emailsPerPage, setEmailsPerPage] = useState(settings.emailsPerPage || 50);
  const [signature, setSignature] = useState(settings.signature || '');

  // Notifications state
  const [notifyNew, setNotifyNew] = useState(settings.notifyNew !== false);
  const [notifySound, setNotifySound] = useState(settings.notifySound || false);

  const initials = getInitials(user?.display_name, user?.email);
  const avatarColor = getAvatarColor(user?.email);

  async function saveProfile() {
    if (!displayName.trim()) return toast.error('Display name cannot be empty');
    setSaving(true);
    try {
      await api.updateProfile({ displayName: displayName.trim() });
      const updated = await api.getMe();
      setUser(updated);
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function savePassword() {
    if (!currentPassword) return toast.error('Enter your current password');
    if (!newPassword) return toast.error('Enter a new password');
    if (newPassword.length < 8) return toast.error('New password must be at least 8 characters');
    if (newPassword !== confirmPassword) return toast.error('Passwords do not match');
    setSaving(true);
    try {
      await api.updateProfile({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed successfully!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function savePreferences() {
    setSaving(true);
    try {
      const newSettings = { ...settings, theme, emailsPerPage, signature };
      await api.updateProfile({ settings: newSettings });
      const updated = await api.getMe();
      setUser(updated);
      toast.success('Preferences saved!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveNotifications() {
    setSaving(true);
    try {
      const newSettings = { ...settings, notifyNew, notifySound };
      await api.updateProfile({ settings: newSettings });
      const updated = await api.getMe();
      setUser(updated);
      toast.success('Notification settings saved!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleSave() {
    if (activeTab === 'profile') saveProfile();
    else if (activeTab === 'password') savePassword();
    else if (activeTab === 'preferences') savePreferences();
    else if (activeTab === 'notifications') saveNotifications();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-surface-900 border border-white/10 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <h2 className="text-white font-semibold text-lg">Account Settings</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10">
            <X size={18} />
          </button>
        </div>

        <div className="flex">
          {/* Sidebar Tabs */}
          <div className="w-44 border-r border-white/8 p-3 space-y-1 shrink-0">
            {/* Avatar */}
            <div className="flex flex-col items-center py-4 mb-2">
              <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${avatarColor} flex items-center justify-center text-lg font-bold text-white mb-2`}>
                {initials}
              </div>
              <div className="text-sm font-medium text-white/90 text-center truncate w-full px-1">
                {user?.display_name || user?.username}
              </div>
              <div className="text-xs text-white/40 text-center truncate w-full px-1">
                {user?.email}
              </div>
            </div>

            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all ${
                  activeTab === id
                    ? 'bg-brand-600/20 text-brand-300'
                    : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}>
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 p-6 min-h-[380px] flex flex-col">

            {/* Profile Tab */}
            {activeTab === 'profile' && (
              <div className="space-y-5 flex-1">
                <h3 className="text-white font-medium">Profile Information</h3>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Display Name</label>
                  <input className="input" value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder="Your display name" />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Username</label>
                  <input className="input opacity-50 cursor-not-allowed" value={user?.username || ''} disabled />
                  <p className="text-xs text-white/30 mt-1">Username cannot be changed</p>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Email Address</label>
                  <input className="input opacity-50 cursor-not-allowed" value={user?.email || ''} disabled />
                  <p className="text-xs text-white/30 mt-1">Email cannot be changed</p>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Member Since</label>
                  <input className="input opacity-50 cursor-not-allowed"
                    value={user?.created_at ? new Date(user.created_at).toLocaleDateString() : ''} disabled />
                </div>
              </div>
            )}

            {/* Password Tab */}
            {activeTab === 'password' && (
              <div className="space-y-5 flex-1">
                <h3 className="text-white font-medium">Change Password</h3>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Current Password</label>
                  <div className="relative">
                    <input className="input pr-10" type={showCurrent ? 'text' : 'password'}
                      value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password" />
                    <button type="button" onClick={() => setShowCurrent(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60">
                      {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">New Password</label>
                  <div className="relative">
                    <input className="input pr-10" type={showNew ? 'text' : 'password'}
                      value={newPassword} onChange={e => setNewPassword(e.target.value)}
                      placeholder="Min 8 characters" />
                    <button type="button" onClick={() => setShowNew(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60">
                      {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Confirm New Password</label>
                  <div className="relative">
                    <input className="input pr-10" type="password"
                      value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password" />
                    {confirmPassword && newPassword === confirmPassword && (
                      <Check size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-green-400" />
                    )}
                  </div>
                </div>
                {newPassword && newPassword.length < 8 && (
                  <p className="text-xs text-red-400">Password must be at least 8 characters</p>
                )}
              </div>
            )}

            {/* Preferences Tab */}
            {activeTab === 'preferences' && (
              <div className="space-y-5 flex-1">
                <h3 className="text-white font-medium">Preferences</h3>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Emails Per Page</label>
                  <select className="input bg-surface-900"
                    value={emailsPerPage} onChange={e => setEmailsPerPage(Number(e.target.value))}>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Email Signature</label>
                  <textarea className="input resize-none h-28" value={signature}
                    onChange={e => setSignature(e.target.value)}
                    placeholder="Your email signature (optional)" />
                  <p className="text-xs text-white/30 mt-1">Added to the bottom of every email you send</p>
                </div>
              </div>
            )}

            {/* Notifications Tab */}
            {activeTab === 'notifications' && (
              <div className="space-y-5 flex-1">
                <h3 className="text-white font-medium">Notification Settings</h3>

                <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/8">
                  <div>
                    <div className="text-sm text-white font-medium">New Email Notifications</div>
                    <div className="text-xs text-white/40 mt-0.5">Show a notification when you receive a new email</div>
                  </div>
                  <button onClick={() => setNotifyNew(v => !v)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${notifyNew ? 'bg-brand-600' : 'bg-white/20'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${notifyNew ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/8">
                  <div>
                    <div className="text-sm text-white font-medium">Sound Alerts</div>
                    <div className="text-xs text-white/40 mt-0.5">Play a sound when new mail arrives</div>
                  </div>
                  <button onClick={() => setNotifySound(v => !v)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${notifySound ? 'bg-brand-600' : 'bg-white/20'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${notifySound ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-brand-600/10 border border-brand-500/20 text-xs text-brand-300">
                  Browser notifications require permission. You may be prompted to allow notifications the first time.
                </div>
              </div>
            )}

            {/* Save Button */}
            <div className="pt-4 border-t border-white/8 mt-auto">
              <button onClick={handleSave} disabled={saving}
                className="btn-primary w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed">
                <Save size={15} />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
