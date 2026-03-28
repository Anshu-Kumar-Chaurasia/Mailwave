// src/components/ComposeModal.jsx
import { useState, useEffect, useRef } from 'react';
import { X, Minimize2, Maximize2, Paperclip, Send, Sparkles, ChevronDown, Bold, Italic, Underline, List, Link, AlignLeft, Loader } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExt from '@tiptap/extension-underline';
import LinkExt from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import useStore from '../store/useStore';
import api from '../utils/api';
import toast from 'react-hot-toast';

// Placeholder extension
import { Extension } from '@tiptap/core';

export default function ComposeModal({ onRefresh }) {
  const { closeCompose, composeData, user } = useStore(s => ({
    closeCompose: s.closeCompose,
    composeData: s.composeData,
    user: s.user,
  }));

  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const fileRef = useRef();

  const editor = useEditor({
    extensions: [
      StarterKit,
      UnderlineExt,
      LinkExt.configure({ openOnClick: false }),
    ],
    content: '',
    editorProps: {
      attributes: {
        class: 'ProseMirror min-h-[200px] outline-none text-white/80 text-sm leading-relaxed',
        'data-placeholder': 'Write your message...',
      }
    }
  });

  // Initialize with compose data
  useEffect(() => {
    if (!composeData) return;
    if (composeData.to) setTo(Array.isArray(composeData.to) ? composeData.to.join(', ') : composeData.to);
    if (composeData.subject) setSubject(composeData.subject);
    if (composeData.initialBody && editor) editor.commands.setContent(`<p>${composeData.initialBody.replace(/\n/g, '</p><p>')}</p>`);
    if (composeData.quotedBody && editor && !composeData.initialBody) {
      const quoted = `<p></p><p></p><blockquote><p><strong>From:</strong> ${composeData.quotedFrom || ''}</p>${composeData.quotedBody.split('\n').map(l => `<p>${l}</p>`).join('')}</blockquote>`;
      editor.commands.setContent(quoted);
      editor.commands.focus('start');
    }
  }, [composeData, editor]);

  async function handleSend(isDraft = false) {
    if (!to && !isDraft) return toast.error('Add at least one recipient');
    setSending(true);
    try {
      const toArr = to.split(',').map(s => s.trim()).filter(Boolean);
      const ccArr = cc.split(',').map(s => s.trim()).filter(Boolean);
      const bccArr = bcc.split(',').map(s => s.trim()).filter(Boolean);
      const htmlBody = editor?.getHTML() || '';
      const textBody = editor?.getText() || '';

      await api.sendMessage({
        to: toArr, cc: ccArr, bcc: bccArr, subject,
        bodyText: textBody, bodyHtml: htmlBody,
        inReplyTo: composeData?.inReplyTo,
        isDraft,
      });

      toast.success(isDraft ? 'Draft saved' : 'Email sent!');
      closeCompose();
      onRefresh();
    } catch (err) {
      toast.error(err.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  }

  async function handleAiCompose() {
    if (!aiPrompt.trim()) return toast.error('Enter a prompt');
    setAiLoading(true);
    try {
      const data = await api.aiCompose(aiPrompt, `Subject: ${subject}\nTo: ${to}`, 'professional', 'medium');
      editor?.commands.setContent(`<p>${data.body.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>')}</p>`);
      setAiPrompt('');
      setShowAiPanel(false);
      toast.success('AI draft generated!');
    } catch (err) {
      toast.error(err.message || 'AI compose failed');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleAiSubject() {
    const text = editor?.getText();
    if (!text) return toast.error('Write the body first');
    setAiLoading(true);
    try {
      const data = await api.aiSubject(text);
      setSubject(data.subject);
    } catch {
      toast.error('Failed to generate subject');
    } finally {
      setAiLoading(false);
    }
  }

  function handleFile(e) {
    const files = Array.from(e.target.files || []);
    setAttachments(prev => [...prev, ...files]);
  }

  const containerClass = maximized
    ? 'fixed inset-4 z-50 flex flex-col'
    : minimized
    ? 'fixed bottom-0 right-6 w-80 z-50 flex flex-col'
    : 'fixed bottom-0 right-6 w-[560px] z-50 flex flex-col max-h-[80vh]';

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={() => !maximized && setMinimized(true)} />
      <div className={`${containerClass} glass rounded-t-2xl shadow-2xl shadow-black/50 border border-white/10 animate-scale-in`}
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/8 shrink-0 cursor-pointer"
          onClick={() => minimized && setMinimized(false)}>
          <span className="font-semibold text-sm text-white/80">
            {composeData?.subject ? `Re: ${subject.slice(0, 30)}` : 'New Message'}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={(e) => { e.stopPropagation(); setMinimized(v => !v); }}
              className="p-1.5 rounded-lg text-white/30 hover:text-white/70 hover:bg-white/8 transition-all">
              <Minimize2 size={13} />
            </button>
            <button onClick={(e) => { e.stopPropagation(); setMaximized(v => !v); }}
              className="p-1.5 rounded-lg text-white/30 hover:text-white/70 hover:bg-white/8 transition-all">
              <Maximize2 size={13} />
            </button>
            <button onClick={closeCompose}
              className="p-1.5 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-all">
              <X size={13} />
            </button>
          </div>
        </div>

        {!minimized && (
          <>
            {/* Fields */}
            <div className="border-b border-white/6 shrink-0">
              {/* From */}
              <div className="flex items-center px-4 py-2 border-b border-white/6">
                <span className="text-xs text-white/30 w-10 shrink-0">From</span>
                <span className="text-sm text-white/50">{user?.email}</span>
              </div>

              {/* To */}
              <div className="flex items-center px-4 py-2 border-b border-white/6 gap-2">
                <span className="text-xs text-white/30 w-10 shrink-0">To</span>
                <input
                  value={to} onChange={e => setTo(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/20"
                  placeholder="recipient@example.com"
                />
                <div className="flex gap-1">
                  {!showCc && <button onClick={() => setShowCc(true)} className="text-xs text-white/25 hover:text-white/50 px-1">CC</button>}
                  {!showBcc && <button onClick={() => setShowBcc(true)} className="text-xs text-white/25 hover:text-white/50 px-1">BCC</button>}
                </div>
              </div>

              {showCc && (
                <div className="flex items-center px-4 py-2 border-b border-white/6">
                  <span className="text-xs text-white/30 w-10 shrink-0">CC</span>
                  <input value={cc} onChange={e => setCc(e.target.value)}
                    className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/20"
                    placeholder="cc@example.com" />
                </div>
              )}

              {showBcc && (
                <div className="flex items-center px-4 py-2 border-b border-white/6">
                  <span className="text-xs text-white/30 w-10 shrink-0">BCC</span>
                  <input value={bcc} onChange={e => setBcc(e.target.value)}
                    className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/20"
                    placeholder="bcc@example.com" />
                </div>
              )}

              {/* Subject */}
              <div className="flex items-center px-4 py-2 gap-2">
                <span className="text-xs text-white/30 w-10 shrink-0">Subject</span>
                <input value={subject} onChange={e => setSubject(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/20 font-medium"
                  placeholder="Subject" />
                <button onClick={handleAiSubject} disabled={aiLoading}
                  className="text-white/20 hover:text-brand-400 transition-colors" title="AI: Generate subject">
                  <Sparkles size={13} />
                </button>
              </div>
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-0.5 px-3 py-1.5 border-b border-white/6 shrink-0 flex-wrap">
              <ToolBtn icon={Bold} onClick={() => editor?.chain().focus().toggleBold().run()} active={editor?.isActive('bold')} />
              <ToolBtn icon={Italic} onClick={() => editor?.chain().focus().toggleItalic().run()} active={editor?.isActive('italic')} />
              <ToolBtn icon={Underline} onClick={() => editor?.chain().focus().toggleUnderline().run()} active={editor?.isActive('underline')} />
              <div className="w-px h-4 bg-white/10 mx-1" />
              <ToolBtn icon={List} onClick={() => editor?.chain().focus().toggleBulletList().run()} active={editor?.isActive('bulletList')} />
              <div className="w-px h-4 bg-white/10 mx-1" />
              <button onClick={() => setShowAiPanel(v => !v)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs transition-all ${showAiPanel ? 'bg-brand-600/20 text-brand-300' : 'text-white/40 hover:text-white/70 hover:bg-white/8'}`}>
                <Sparkles size={12} /> AI Write
              </button>
            </div>

            {/* AI Panel */}
            {showAiPanel && (
              <div className="px-3 py-2.5 border-b border-white/6 bg-brand-600/5 shrink-0">
                <div className="flex gap-2">
                  <input
                    value={aiPrompt}
                    onChange={e => setAiPrompt(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAiCompose()}
                    className="input text-sm py-1.5 flex-1"
                    placeholder='e.g. "Decline the meeting politely"'
                    autoFocus
                  />
                  <button onClick={handleAiCompose} disabled={aiLoading}
                    className="btn-primary text-xs py-1.5 px-3 shrink-0">
                    {aiLoading ? <Loader size={13} className="animate-spin" /> : 'Generate'}
                  </button>
                </div>
              </div>
            )}

            {/* Editor */}
            <div className="flex-1 overflow-y-auto px-4 py-3 min-h-[160px]">
              <EditorContent editor={editor} />
            </div>

            {/* Attachments */}
            {attachments.length > 0 && (
              <div className="px-4 py-2 border-t border-white/6 flex flex-wrap gap-2 shrink-0">
                {attachments.map((f, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-xs bg-white/8 px-2 py-1 rounded-lg text-white/60">
                    <Paperclip size={11} />
                    <span className="max-w-[120px] truncate">{f.name}</span>
                    <button onClick={() => setAttachments(a => a.filter((_, j) => j !== i))}
                      className="text-white/30 hover:text-white/60 ml-1">
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-white/8 shrink-0">
              <div className="flex items-center gap-2">
                <button onClick={handleSend} disabled={sending}
                  className="btn-primary text-sm py-2 px-4 disabled:opacity-50">
                  {sending ? <Loader size={14} className="animate-spin" /> : <><Send size={14} /> Send</>}
                </button>
                <button onClick={() => handleSend(true)} disabled={sending}
                  className="btn-ghost text-xs py-2 px-3 text-white/40">
                  Save draft
                </button>
              </div>
              <button onClick={() => fileRef.current?.click()}
                className="btn-ghost text-xs py-1.5 px-2 text-white/30">
                <Paperclip size={14} />
              </button>
            </div>
          </>
        )}
      </div>
      <input ref={fileRef} type="file" multiple className="hidden" onChange={handleFile} />
    </>
  );
}

function ToolBtn({ icon: Icon, onClick, active }) {
  return (
    <button onClick={onClick}
      className={`p-1.5 rounded-lg transition-all ${active ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70 hover:bg-white/8'}`}>
      <Icon size={13} />
    </button>
  );
}
