// src/store/useStore.js
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import api from '../utils/api';

const useStore = create(
  subscribeWithSelector((set, get) => ({
    // Auth
    user: null,
    isAuthenticated: false,
    authLoading: true,

    setUser: (user) => set({ user, isAuthenticated: !!user, authLoading: false }),
    logout: async () => {
      const rt = localStorage.getItem('refreshToken');
      try { await api.logout(rt); } catch {}
      api.clearTokens();
      set({ user: null, isAuthenticated: false, messages: [], mailboxes: [] });
    },

    // Mailboxes
    mailboxes: [],
    activeMailbox: 'INBOX',
    setActiveMailbox: (name) => set({ activeMailbox: name, selectedMessage: null, messages: [], page: 1 }),
    setMailboxes: (mailboxes) => set({ mailboxes }),

    // Messages
    messages: [],
    totalMessages: 0,
    page: 1,
    messagesLoading: false,
    selectedMessage: null,
    selectedIds: new Set(),

    setMessages: (messages, total) => set({ messages, totalMessages: total, messagesLoading: false }),
    setPage: (page) => set({ page }),
    setMessagesLoading: (v) => set({ messagesLoading: v }),
    setSelectedMessage: (msg) => set({ selectedMessage: msg, selectedIds: new Set() }),

    toggleSelectMessage: (id) => set(state => {
      const newSet = new Set(state.selectedIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return { selectedIds: newSet };
    }),
    clearSelection: () => set({ selectedIds: new Set() }),

    markAsRead: (id) => set(state => ({
      messages: state.messages.map(m =>
        m.id === id ? { ...m, is_read: 1 } : m
      )
    })),

    markAsStarred: (id, starred) => set(state => ({
      messages: state.messages.map(m =>
        m.id === id ? { ...m, is_starred: starred ? 1 : 0 } : m
      )
    })),

    removeMessage: (id) => set(state => ({
      messages: state.messages.filter(m => m.id !== id),
      selectedMessage: state.selectedMessage?.id === id ? null : state.selectedMessage,
    })),

    // Compose
    composeOpen: false,
    composeData: null,
    openCompose: (data = null) => set({ composeOpen: true, composeData: data }),
    closeCompose: () => set({ composeOpen: false, composeData: null }),

    // Search
    searchQuery: '',
    setSearchQuery: (q) => set({ searchQuery: q }),

    // UI
    sidebarCollapsed: false,
    toggleSidebar: () => set(s => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    theme: 'dark',
  }))
);

export default useStore;
