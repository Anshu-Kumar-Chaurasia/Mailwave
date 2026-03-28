// src/components/Sidebar.jsx
import { useState } from 'react';
import {
  Zap, Inbox, Send, FileText, Trash2, AlertTriangle, Star,
  Archive, Plus, ChevronDown, Settings, LogOut, User,
  PanelLeftClose, PanelLeft, Folder
} from 'lucide-react';
import useStore from '../store/useStore';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { getInitials, getAvatarColor } from '../utils/format';
import ProfileModal from './ProfileModal';

const SYSTEM_FOLDERS = [
  { name: 'INBOX', label: 'Inbox', icon: Inbox, type: 'inbox' },
  { name: 'Starred', label: 'Starred', icon: Star, type: 'starred' },
  { name: 'Sent', label: 'Sent', icon: Send, type: 'sent' },
  { name: 'Drafts', label: 'Drafts', icon: FileText, type: 'drafts' },
  { name: 'Archive', label: 'Archive', icon: Archive, type: 'archive' },
  { name: 'Spam', label: 'Spam', icon: AlertTriangle, type: 'spam' },
  { name: 'Trash', label: 'Trash', icon: Trash2, type: 'trash' },
];

export default function Sidebar({ onRefresh }) {
  const { user, logout, mailboxes, activeMailbox, setActiveMailbox, openCompose, sidebarCollapsed, toggleSidebar } = useStore();
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileTab, setProfileTab] = useState('profile');

  const systemFolderNames = SYSTEM_FOLDERS.map(f => f.name);
  const customFolders = mailboxes.filter(m => !systemFolderNames.includes(m.name));

  function getUnread(name) {
    return mailboxes.find(m => m.name === name)?.unread_count || 0;
  }

  async function createFolder() {
    if (!newFolderName.trim()) return;
    try {
      await api.createMailbox(newFolderName.trim());
      const updated = await api.getMailboxes();
      useStore.getState().setMailboxes(updated);
      setNewFolderName('');
      setShowNewFolder(false);
      toast.success('Folder created');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleLogout() {
    await logout();
    window.location.href = '/login';
  }

  function openProfile() {
    setProfileTab('profile');
    setShowUserMenu(false);
    setShowProfileModal(true);
  }

  function openSettings() {
    setProfileTab('preferences');
    setShowUserMenu(false);
    setShowProfileModal(true);
  }

  const initials = getInitials(user?.display_name, user?.email);
  const avatarColor = getAvatarColor(user?.email);

  if (sidebarCollapsed) {
    return (
      <div className="w-16 flex flex-col items-center py-4 gap-2 border-r border-white/10 bg-surface-900/50">
        <button onClick={toggleSidebar} className="btn-ghost p-2">
          <PanelLeft size={18} />
        </button>
        <button onClick={() => openCompose()} className="w-10 h-10 bg-brand-600 rounded-xl flex items-center justify-center hover:bg-brand-500 transition-colors mt-2">
          <Plus size={18} />
        </button>
        <div className="flex-1" />
        {SYSTEM_FOLDERS.map(({ name, icon: Icon }) => {
          const unread = getUnread(name);
          return (
            <button key={name} onClick={() => setActiveMailbox(name)}
              className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-all ${activeMailbox === name ? 'bg-brand-600/20 text-brand-300' : 'text-white/40 hover:text-white hover:bg-white/10'}`}>
              <Icon size={18} />
              {unread > 0 && <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-brand-500 rounded-full text-[9px] flex items-center justify-center font-bold">{unread > 9 ? '9+' : unread}</span>}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <div className="w-64 flex flex-col border-r border-white/10 bg-surface-900/30">
        {/* Header */}
        <div className="px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-brand-600 rounded-lg flex items-center justify-center">
              <Zap size={15} className="text-white" />
            </div>
            <span className="font-bold text-white text-lg tracking-tight">MailWave</span>
          </div>
          <button onClick={toggleSidebar} className="text-white/30 hover:text-white/60 transition-colors p-1">
            <PanelLeftClose size={16} />
          </button>
        </div>

        {/* Compose */}
        <div className="px-3 mb-3">
          <button onClick={() => openCompose()} className="w-full btn-primary justify-center py-2.5 text-sm">
            <Plus size={16} /> Compose
          </button>
        </div>

        {/* Folders */}
        <div className="flex-1 overflow-y-auto px-2 space-y-0.5">
          {SYSTEM_FOLDERS.map(({ name, label, icon: Icon }) => {
            const unread = getUnread(name);
            return (
              <button key={name} onClick={() => setActiveMailbox(name)}
                className={`sidebar-item w-full text-sm ${activeMailbox === name ? 'active' : ''}`}>
                <Icon size={16} className="shrink-0" />
                <span className="flex-1 text-left">{label}</span>
                {unread > 0 && (
                  <span className="text-xs bg-brand-600/30 text-brand-300 px-1.5 py-0.5 rounded-full font-medium min-w-[20px] text-center">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
            );
          })}

          {/* Custom folders */}
          {customFolders.length > 0 && (
            <div className="pt-2">
              <div className="px-3 py-1.5 text-xs font-semibold text-white/30 uppercase tracking-wider">Folders</div>
              {customFolders.map(folder => (
                <button key={folder.id} onClick={() => setActiveMailbox(folder.name)}
                  className={`sidebar-item w-full text-sm ${activeMailbox === folder.name ? 'active' : ''}`}>
                  <Folder size={15} className="shrink-0" />
                  <span className="flex-1 text-left truncate">{folder.name}</span>
                  {folder.unread_count > 0 && (
                    <span className="text-xs bg-white/10 text-white/50 px-1.5 py-0.5 rounded-full">{folder.unread_count}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* New folder */}
          {showNewFolder ? (
            <div className="px-2 py-1">
              <input autoFocus value={newFolderName}
                onChange={e => setNewFolderName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') createFolder(); if (e.key === 'Escape') setShowNewFolder(false); }}
                className="input text-sm py-1.5" placeholder="Folder name..." />
            </div>
          ) : (
            <button onClick={() => setShowNewFolder(true)}
              className="sidebar-item w-full text-sm text-white/30 hover:text-white/60 mt-1">
              <Plus size={15} /> New folder
            </button>
          )}
        </div>

        {/* User */}
        <div className="border-t border-white/10 p-3">
          <div className="relative">
            <button onClick={() => setShowUserMenu(v => !v)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition-colors">
              <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${avatarColor} flex items-center justify-center text-xs font-bold text-white shrink-0`}>
                {initials}
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="text-sm font-medium text-white/90 truncate">{user?.display_name || user?.username}</div>
                <div className="text-xs text-white/40 truncate">{user?.email}</div>
              </div>
              <ChevronDown size={14} className={`text-white/30 transition-transform ${showUserMenu ? 'rotate-180' : ''}`} />
            </button>

            {showUserMenu && (
              <div className="absolute bottom-full left-0 right-0 mb-1 glass rounded-xl py-1 z-50">
                <button onClick={openProfile}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors">
                  <User size={14} /> Profile
                </button>
                <button onClick={openSettings}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors">
                  <Settings size={14} /> Settings
                </button>
                <div className="border-t border-white/10 my-1" />
                <button onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-400/80 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <LogOut size={14} /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Profile / Settings Modal */}
      {showProfileModal && (
        <ProfileModal
          initialTab={profileTab}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </>
  );
}
