// src/components/MessageList.jsx
import { useState, useCallback } from 'react';
import {
  Search, RefreshCw, Filter, CheckSquare, Square, Trash2,
  MailOpen, Star, Archive, ChevronDown, X, SortDesc
} from 'lucide-react';
import useStore from '../store/useStore';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { formatMessageDate, getInitials, getAvatarColor, truncate } from '../utils/format';

export default function MessageList({ onRefresh }) {
  const {
    messages, messagesLoading, activeMailbox, selectedMessage, setSelectedMessage,
    selectedIds, toggleSelectMessage, clearSelection, markAsRead, markAsStarred,
    removeMessage, searchQuery, setSearchQuery, totalMessages
  } = useStore();

  const [filterOpen, setFilterOpen] = useState(false);

  async function handleMessageClick(msg) {
    setSelectedMessage(msg);
    if (!msg.is_read) {
      markAsRead(msg.id);
      try { await api.updateMessage(msg.id, { is_read: true }); } catch {}
    }
  }

  async function handleStar(e, msg) {
    e.stopPropagation();
    markAsStarred(msg.id, !msg.is_starred);
    try {
      await api.updateMessage(msg.id, { is_starred: !msg.is_starred });
    } catch {
      markAsStarred(msg.id, msg.is_starred); // revert
    }
  }

  async function handleDelete(e, msg) {
    e.stopPropagation();
    removeMessage(msg.id);
    try {
      if (activeMailbox === 'Trash') {
        await api.deleteMessage(msg.id);
      } else {
        await api.updateMessage(msg.id, { mailbox: 'Trash' });
      }
      toast.success('Moved to trash');
    } catch (err) {
      toast.error('Failed to delete');
    }
  }

  async function handleBatchDelete() {
    const ids = Array.from(selectedIds);
    try {
      await api.batchUpdateMessages({ ids, mailbox: 'Trash' });
      ids.forEach(id => removeMessage(id));
      clearSelection();
      toast.success(`${ids.length} messages moved to trash`);
    } catch {
      toast.error('Batch operation failed');
    }
  }

  async function handleBatchRead() {
    const ids = Array.from(selectedIds);
    try {
      await api.batchUpdateMessages({ ids, is_read: true });
      ids.forEach(id => markAsRead(id));
      clearSelection();
    } catch {}
  }

  function handleSearch(e) {
    e.preventDefault();
    onRefresh();
  }

  return (
    <div className="w-80 flex flex-col border-r border-white/6 bg-surface-900/20">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-white/6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-white text-sm">
            {activeMailbox === 'INBOX' ? 'Inbox' : activeMailbox}
            {totalMessages > 0 && <span className="ml-2 text-white/30 font-normal text-xs">{totalMessages}</span>}
          </h2>
          <div className="flex items-center gap-1">
            <button onClick={onRefresh} className="btn-ghost p-1.5 text-white/40">
              <RefreshCw size={14} className={messagesLoading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Search */}
        <form onSubmit={handleSearch} className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="input pl-8 pr-8 py-2 text-sm"
            placeholder="Search messages..."
          />
          {searchQuery && (
            <button type="button" onClick={() => { setSearchQuery(''); onRefresh(); }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60">
              <X size={13} />
            </button>
          )}
        </form>
      </div>

      {/* Batch actions */}
      {selectedIds.size > 0 && (
        <div className="px-3 py-2 flex items-center gap-2 bg-brand-600/10 border-b border-brand-500/20">
          <span className="text-xs text-brand-300 flex-1">{selectedIds.size} selected</span>
          <button onClick={handleBatchRead} className="btn-ghost py-1 px-2 text-xs text-white/60">
            <MailOpen size={13} /> Read
          </button>
          <button onClick={handleBatchDelete} className="btn-ghost py-1 px-2 text-xs text-red-400/80 hover:text-red-400">
            <Trash2 size={13} /> Delete
          </button>
          <button onClick={clearSelection} className="text-white/30 hover:text-white/60 p-1">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        {messagesLoading && messages.length === 0 ? (
          <div className="space-y-0">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="px-4 py-3.5 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full shimmer" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 rounded-full shimmer w-3/4" />
                    <div className="h-2.5 rounded-full shimmer w-1/2" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-8">
            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
              <MailOpen size={24} className="text-white/20" />
            </div>
            <p className="text-white/40 text-sm font-medium">No messages</p>
            <p className="text-white/20 text-xs mt-1">
              {searchQuery ? 'No results for your search' : `${activeMailbox} is empty`}
            </p>
          </div>
        ) : (
          messages.map(msg => (
            <MessageRow
              key={msg.id}
              msg={msg}
              isSelected={selectedMessage?.id === msg.id}
              isChecked={selectedIds.has(msg.id)}
              onClick={() => handleMessageClick(msg)}
              onCheck={(e) => { e.stopPropagation(); toggleSelectMessage(msg.id); }}
              onStar={(e) => handleStar(e, msg)}
              onDelete={(e) => handleDelete(e, msg)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function MessageRow({ msg, isSelected, isChecked, onClick, onCheck, onStar, onDelete }) {
  const [hovered, setHovered] = useState(false);
  
  const addresses = Array.isArray(msg.to_addresses) ? msg.to_addresses : (msg.to_addresses ? JSON.parse(msg.to_addresses) : []);
  const from = msg.from_name || msg.from_address || 'Unknown';
  const initials = getInitials(msg.from_name, msg.from_address);
  const color = getAvatarColor(msg.from_address);

  return (
    <div
      className={`message-row ${!msg.is_read ? 'unread' : ''} ${isSelected ? 'selected' : ''}`}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Avatar / Checkbox */}
      <div className="shrink-0 w-8 h-8 relative">
        {hovered || isChecked ? (
          <button onClick={onCheck} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors">
            {isChecked
              ? <CheckSquare size={16} className="text-brand-400" />
              : <Square size={16} className="text-white/40" />
            }
          </button>
        ) : (
          <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${color} flex items-center justify-center text-[10px] font-bold text-white`}>
            {initials}
          </div>
        )}
        {!msg.is_read && (
          <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-brand-500 rounded-full" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <span className={`text-sm truncate ${msg.is_read ? 'text-white/60 font-normal' : 'text-white font-semibold'}`}>
            {truncate(from, 22)}
          </span>
          <span className="text-xs text-white/30 shrink-0 ml-2">
            {formatMessageDate(msg.sent_at || msg.received_at)}
          </span>
        </div>
        <div className={`text-xs truncate mb-0.5 ${msg.is_read ? 'text-white/40' : 'text-white/70'}`}>
          {msg.subject || '(no subject)'}
        </div>
        <div className="text-xs text-white/25 truncate">
          {truncate(msg.body_text, 60)}
        </div>
        {msg.attachment_count > 0 && (
          <div className="mt-1 flex items-center gap-1">
            <div className="w-3 h-3 bg-white/10 rounded text-white/30 flex items-center justify-center text-[8px]">📎</div>
            <span className="text-[10px] text-white/30">{msg.attachment_count} attachment{msg.attachment_count !== 1 ? 's' : ''}</span>
          </div>
        )}
      </div>

      {/* Actions on hover */}
      {hovered && (
        <div className="flex flex-col gap-1 shrink-0">
          <button onClick={onStar} className={`p-1 rounded transition-colors ${msg.is_starred ? 'text-amber-400' : 'text-white/20 hover:text-amber-400'}`}>
            <Star size={13} fill={msg.is_starred ? 'currentColor' : 'none'} />
          </button>
          <button onClick={onDelete} className="p-1 rounded text-white/20 hover:text-red-400 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
