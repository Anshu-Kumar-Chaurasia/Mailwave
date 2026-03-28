// src/pages/MailApp.jsx
import { useEffect, useCallback } from 'react';
import useStore from '../store/useStore';
import api from '../utils/api';
import Sidebar from '../components/Sidebar';
import MessageList from '../components/MessageList';
import MessageView from '../components/MessageView';
import ComposeModal from '../components/ComposeModal';
import toast from 'react-hot-toast';

export default function MailApp() {
  const {
    activeMailbox, setMailboxes, setMessages, setMessagesLoading,
    page, searchQuery, composeOpen
  } = useStore();

  // Load mailboxes
  useEffect(() => {
    api.getMailboxes()
      .then(data => setMailboxes(data))
      .catch(() => {});
  }, []);

  // Load messages
  const loadMessages = useCallback(async () => {
    setMessagesLoading(true);
    try {
      const params = { mailbox: activeMailbox, page, limit: 50 };
      if (searchQuery) params.search = searchQuery;
      const data = await api.getMessages(params);
      setMessages(data.messages, data.pagination.total);
    } catch (err) {
      toast.error('Failed to load messages');
      setMessagesLoading(false);
    }
  }, [activeMailbox, page, searchQuery]);

  useEffect(() => {
    loadMessages();
    // Poll for new messages every 30s
    const interval = setInterval(loadMessages, 30000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  return (
    <div className="h-screen flex bg-surface-950 overflow-hidden">
      <Sidebar onRefresh={loadMessages} />
      <MessageList onRefresh={loadMessages} />
      <MessageView onRefresh={loadMessages} />
      {composeOpen && <ComposeModal onRefresh={loadMessages} />}
    </div>
  );
}
