// src/components/MessageView.jsx
import { useState, useEffect } from 'react';
import {
  Reply, ReplyAll, Forward, Trash2, Star, Archive, MoreHorizontal,
  Paperclip, Download, ChevronDown, X, Sparkles, Clock
} from 'lucide-react';
import DOMPurify from 'dompurify';
import useStore from '../store/useStore';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { formatFullDate, formatFileSize, getInitials, getAvatarColor, parseAddresses } from '../utils/format';

export default function MessageView({ onRefresh }) {
  const { selectedMessage, setSelectedMessage, markAsStarred, removeMessage, openCompose, activeMailbox } = useStore();
  const [fullMessage, setFullMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [showHtml, setShowHtml] = useState(true);

  useEffect(() => {
    if (!selectedMessage) { setFullMessage(null); return; }
    setLoading(true);
    setAiSummary('');
    api.getMessage(selectedMessage.id)
      .then(data => { setFullMessage(data); setLoading(false); })
      .catch(() => { toast.error('Failed to load message'); setLoading(false); });
  }, [selectedMessage?.id]);

  async function handleStar() {
    if (!fullMessage) return;
    const newVal = !fullMessage.is_starred;
    setFullMessage(f => ({ ...f, is_starred: newVal }));
    markAsStarred(fullMessage.id, newVal);
    await api.updateMessage(fullMessage.id, { is_starred: newVal });
  }

  async function handleDelete() {
    if (!fullMessage) return;
    removeMessage(fullMessage.id);
    setSelectedMessage(null);
    if (activeMailbox === 'Trash') {
      await api.deleteMessage(fullMessage.id);
    } else {
      await api.updateMessage(fullMessage.id, { mailbox: 'Trash' });
    }
    toast.success('Moved to trash');
    onRefresh();
  }

  async function handleArchive() {
    if (!fullMessage) return;
    await api.updateMessage(fullMessage.id, { mailbox: 'Archive' });
    removeMessage(fullMessage.id);
    setSelectedMessage(null);
    toast.success('Archived');
    onRefresh();
  }

  async function handleAiSummary() {
    if (!fullMessage || summaryLoading) return;
    setSummaryLoading(true);
    try {
      const data = await api.aiSummarize(fullMessage.subject, fullMessage.body_text || fullMessage.body_html);
      setAiSummary(data.summary);
    } catch (err) {
      toast.error(err.message || 'AI unavailable');
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleReply(all = false) {
    if (!fullMessage) return;
    const toAddrs = all
      ? [fullMessage.from_address, ...(parseAddresses(fullMessage.to_addresses) || [])]
      : [fullMessage.from_address];
    openCompose({
      to: toAddrs,
      subject: fullMessage.subject?.startsWith('Re:') ? fullMessage.subject : `Re: ${fullMessage.subject}`,
      inReplyTo: fullMessage.message_id,
      quotedBody: fullMessage.body_text || '',
      quotedFrom: fullMessage.from_name || fullMessage.from_address,
      quotedDate: fullMessage.sent_at || fullMessage.received_at,
    });
  }

  async function handleForward() {
    if (!fullMessage) return;
    openCompose({
      subject: `Fwd: ${fullMessage.subject}`,
      quotedBody: fullMessage.body_text || '',
      quotedFrom: fullMessage.from_name || fullMessage.from_address,
      quotedDate: fullMessage.sent_at || fullMessage.received_at,
    });
  }

  async function handleAiReply() {
    if (!fullMessage) return;
    try {
      toast.loading('Generating reply...', { id: 'ai-reply' });
      const data = await api.aiReply(fullMessage.subject, fullMessage.body_text);
      toast.dismiss('ai-reply');
      openCompose({
        to: [fullMessage.from_address],
        subject: `Re: ${fullMessage.subject}`,
        inReplyTo: fullMessage.message_id,
        initialBody: data.reply,
      });
    } catch {
      toast.error('AI reply failed', { id: 'ai-reply' });
    }
  }

  if (!selectedMessage) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-12 bg-surface-950/50">
        <div className="w-20 h-20 rounded-2xl bg-white/4 flex items-center justify-center mb-6 border border-white/8">
          <span className="text-4xl opacity-50">✉️</span>
        </div>
        <h3 className="text-white/40 font-medium text-lg mb-2">No message selected</h3>
        <p className="text-white/20 text-sm max-w-xs">
          Select a message from the list to read it here
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const msg = fullMessage || selectedMessage;
  const from = msg.from_name || msg.from_address;
  const color = getAvatarColor(msg.from_address);
  const initials = getInitials(msg.from_name, msg.from_address);
  const toAddrs = parseAddresses(msg.to_addresses);
  const ccAddrs = parseAddresses(msg.cc_addresses);
  const attachments = fullMessage?.attachments || [];

  const safeHtml = msg.body_html
    ? DOMPurify.sanitize(msg.body_html, { ADD_ATTR: ['target'], FORCE_BODY: true })
    : null;

  return (
    <div className="flex-1 flex flex-col bg-surface-950/50 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/6 shrink-0">
        <div className="flex items-center gap-1">
          <button onClick={() => handleReply(false)} className="btn-ghost text-xs py-1.5 px-3">
            <Reply size={14} /> Reply
          </button>
          <button onClick={() => handleReply(true)} className="btn-ghost text-xs py-1.5 px-3">
            <ReplyAll size={14} /> Reply All
          </button>
          <button onClick={handleForward} className="btn-ghost text-xs py-1.5 px-3">
            <Forward size={14} /> Forward
          </button>
          <div className="w-px h-4 bg-white/10 mx-1" />
          <button onClick={handleAiReply} className="btn-ghost text-xs py-1.5 px-3 text-brand-400 hover:text-brand-300">
            <Sparkles size={14} /> AI Reply
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={handleStar} className={`btn-ghost py-1.5 px-2 ${msg.is_starred ? 'text-amber-400' : ''}`}>
            <Star size={15} fill={msg.is_starred ? 'currentColor' : 'none'} />
          </button>
          <button onClick={handleArchive} className="btn-ghost py-1.5 px-2">
            <Archive size={15} />
          </button>
          <button onClick={handleDelete} className="btn-ghost py-1.5 px-2 text-white/40 hover:text-red-400">
            <Trash2 size={15} />
          </button>
          <button onClick={() => setSelectedMessage(null)} className="btn-ghost py-1.5 px-2 text-white/30 ml-1">
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Message content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-8 py-8">
          {/* Subject */}
          <h1 className="text-xl font-bold text-white mb-6 leading-tight">
            {msg.subject || '(no subject)'}
          </h1>

          {/* AI Summary */}
          {aiSummary ? (
            <div className="mb-5 p-4 rounded-xl bg-brand-600/10 border border-brand-500/20">
              <div className="flex items-center gap-2 text-brand-300 text-xs font-semibold mb-2">
                <Sparkles size={12} /> AI Summary
              </div>
              <p className="text-white/70 text-sm leading-relaxed">{aiSummary}</p>
            </div>
          ) : (
            <button onClick={handleAiSummary} disabled={summaryLoading}
              className="mb-5 flex items-center gap-2 text-xs text-brand-400/60 hover:text-brand-400 transition-colors disabled:opacity-50">
              <Sparkles size={12} />
              {summaryLoading ? 'Summarizing...' : 'Summarize with AI'}
            </button>
          )}

          {/* Sender info */}
          <div className="flex items-start gap-4 mb-6">
            <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${color} flex items-center justify-center text-sm font-bold text-white shrink-0`}>
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white text-sm">{from}</span>
                  <span className="text-white/40 text-xs ml-2">&lt;{msg.from_address}&gt;</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-white/30">
                  <Clock size={11} />
                  {formatFullDate(msg.sent_at || msg.received_at)}
                </div>
              </div>
              <button onClick={() => setShowDetails(v => !v)}
                className="flex items-center gap-1 text-xs text-white/30 hover:text-white/50 mt-0.5 transition-colors">
                To: {toAddrs.slice(0, 2).join(', ')}{toAddrs.length > 2 ? ` +${toAddrs.length - 2}` : ''}
                <ChevronDown size={11} className={`transition-transform ${showDetails ? 'rotate-180' : ''}`} />
              </button>

              {showDetails && (
                <div className="mt-2 space-y-1 text-xs text-white/40">
                  <div><span className="text-white/20">To:</span> {toAddrs.join(', ')}</div>
                  {ccAddrs.length > 0 && <div><span className="text-white/20">CC:</span> {ccAddrs.join(', ')}</div>}
                </div>
              )}
            </div>
          </div>

          {/* Attachments */}
          {attachments.length > 0 && (
            <div className="mb-6 flex flex-wrap gap-2">
              {attachments.map(att => (
                <a
                  key={att.id}
                  href={`/api/attachments/${att.id}`}
                  download={att.filename}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/8 hover:border-white/15 transition-all text-sm text-white/70 hover:text-white"
                >
                  <Paperclip size={13} className="text-white/40" />
                  <div>
                    <div className="text-xs font-medium truncate max-w-[160px]">{att.filename}</div>
                    <div className="text-[10px] text-white/30">{formatFileSize(att.size)}</div>
                  </div>
                  <Download size={12} className="text-white/30 shrink-0" />
                </a>
              ))}
            </div>
          )}

          {/* Body */}
          <div className="text-white/80 text-sm leading-relaxed">
            {safeHtml && showHtml ? (
              <div className="relative">
                <div className="flex items-center justify-end mb-3">
                  <button onClick={() => setShowHtml(false)}
                    className="text-xs text-white/30 hover:text-white/50 transition-colors">
                    View plain text
                  </button>
                </div>
                <div
                  className="email-body prose prose-invert max-w-none"
                  style={{ fontFamily: 'inherit', fontSize: '14px', lineHeight: '1.6', color: 'rgba(255,255,255,0.8)' }}
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />
              </div>
            ) : (
              <div className="relative">
                {safeHtml && (
                  <div className="flex items-center justify-end mb-3">
                    <button onClick={() => setShowHtml(true)}
                      className="text-xs text-white/30 hover:text-white/50 transition-colors">
                      View HTML
                    </button>
                  </div>
                )}
                <pre className="whitespace-pre-wrap font-sans text-sm text-white/70 leading-relaxed">
                  {msg.body_text || '(empty message)'}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
