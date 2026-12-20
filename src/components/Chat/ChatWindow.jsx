import React, { useState, useEffect, useRef } from 'react';
import { Send, ArrowLeft, Phone, Video, Info, MoreVertical, Trash2, Eraser, Smile, Mic, Image as ImageIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useMessages } from '../../hooks/useMessages';
import { useAuth } from '../../hooks/useAuth';
import { auth } from '../../services/firebase';
import { markChatRead, sendMessage } from '../../services/chatService';
import { clearChatHistoryForMe, hideChatForMe } from '../../services/chatSettingsService';
import { getAvatarFallback } from '../../services/userService';
import ReliableImage from '../Utils/ReliableImage';

const MotionDiv = motion.div;

export default function ChatWindow({ activeChat, onClose, onChatHidden, settingsStatus }) {
  const { currentUser } = useAuth();
  const currentUserId = currentUser?.id || currentUser?.uid;
  const { messages } = useMessages(activeChat?.id, currentUserId, activeChat?.settings?.clearedAt);
  const [messageInput, setMessageInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [managementAction, setManagementAction] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const sendingRef = useRef(false);
  const scrollRef = useRef(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const unreadCount = activeChat?.unreadCount?.[currentUserId] || 0;
  useEffect(() => {
    if (!activeChat?.id || !currentUserId || unreadCount === 0) return;

    markChatRead(activeChat.id, currentUserId).catch((error) => {
      console.error("Failed to mark conversation as read:", error);
    });
  }, [activeChat?.id, currentUserId, unreadCount]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (sendingRef.current || !messageInput.trim() || !activeChat || !currentUser) return;

    const authenticatedUserId = auth.currentUser?.uid;
    if (!authenticatedUserId || authenticatedUserId !== currentUserId) {
      setSendError("Your session has changed. Please sign in again before sending.");
      return;
    }
    if (!activeChat.participants?.includes(authenticatedUserId)) {
      setSendError("You are not a participant in this conversation.");
      return;
    }

    const text = messageInput.trim();
    sendingRef.current = true;
    setIsSending(true);
    setSendError("");

    try {
      await sendMessage(
        activeChat.id,
        authenticatedUserId,
        text,
        {},
        activeChat.participants
      );
      setMessageInput("");
    } catch (error) {
      console.error("Failed to send transmission:", error);
      setSendError("Message failed to send. Your draft is still here. Please try again.");
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleClearHistory = async () => {
    if (!activeChat || managementAction || settingsStatus !== 'ready') return;
    const confirmed = window.confirm(
      'Clear this conversation from your view? The other participant will keep their messages.'
    );
    if (!confirmed) return;

    setMenuOpen(false);
    setManagementAction('clear');
    setActionNotice(null);
    try {
      await clearChatHistoryForMe(activeChat.id);
      setActionNotice({ type: 'success', text: 'Chat history cleared for you.' });
    } catch (error) {
      console.error('Failed to clear chat history:', error);
      setActionNotice({ type: 'error', text: 'Could not clear chat history. Your messages are unchanged.' });
    } finally {
      setManagementAction(null);
    }
  };

  const handleDeleteConversation = async () => {
    if (!activeChat || managementAction || settingsStatus !== 'ready') return;
    const confirmed = window.confirm(
      'Delete this conversation from your chat list? Shared messages will remain available to the other participant, and a new message can make it reappear.'
    );
    if (!confirmed) return;

    setMenuOpen(false);
    setManagementAction('delete');
    setActionNotice(null);
    try {
      await hideChatForMe(activeChat.id);
      setActionNotice({ type: 'success', text: 'Conversation deleted for you.' });
      onChatHidden?.(activeChat.id);
    } catch (error) {
      console.error('Failed to delete conversation for current user:', error);
      setActionNotice({ type: 'error', text: 'Could not delete this conversation. It is still available in your list.' });
    } finally {
      setManagementAction(null);
    }
  };

  if (!activeChat) {
    return (
      <div className="flex-1 flex flex-col bg-slate-[920] relative hidden sm:flex items-center justify-center">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/micro-carbon.png')] opacity-10 pointer-events-none mix-blend-overlay"></div>
        <div className="text-center z-10 px-4">
          {actionNotice && (
            <p role={actionNotice.type === 'error' ? 'alert' : 'status'} className={`mb-4 text-sm ${actionNotice.type === 'error' ? 'text-rose-400' : 'text-emerald-400'}`}>
              {actionNotice.text}
            </p>
          )}
          <div className="w-24 h-24 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(34,211,238,0.1)]">
            <Send className="w-10 h-10 text-cyan-500 transform translate-x-1 -translate-y-1" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2 tracking-wide">Your Transmissions</h2>
          <p className="text-slate-400 mb-6 max-w-sm mx-auto">Select a player to start chatting or initiate a new secure channel.</p>
          <button className="px-6 py-2.5 rounded-full bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400 hover:shadow-[0_0_15px_rgba(34,211,238,0.5)] transition-all">
            Initialize Comm
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-[920] relative flex">
      <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/micro-carbon.png')] opacity-10 pointer-events-none mix-blend-overlay"></div>
      
      {/* Chat Header */}
      <div className="h-16 border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md flex items-center justify-between px-4 z-10">
        <div className="flex items-center gap-3">
          <button 
            onClick={onClose}
            className="sm:hidden p-1.5 -ml-1.5 rounded-full text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative">
            <ReliableImage
              src={activeChat.user?.profileImage || activeChat.user?.avatar || getAvatarFallback(activeChat.user?.username)} 
              alt={activeChat.user?.name} 
              fallbackSrc="/c.jpg"
              fallbackKind="avatar"
              className="w-9 h-9 rounded-full object-cover border border-slate-700" 
            />
            {activeChat.user?.online && (
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-slate-900 rounded-full"></span>
            )}
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">
              {activeChat.user?.name || activeChat.user?.username || "Unknown User"}
            </h3>
            <p className="text-xs text-slate-400">{activeChat.user?.online ? 'Online now' : 'Offline'}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 text-slate-400">
          <button className="p-2 rounded-full hover:bg-slate-800 hover:text-cyan-400 transition-colors hidden sm:block">
            <Phone className="w-5 h-5" />
          </button>
          <button className="p-2 rounded-full hover:bg-slate-800 hover:text-cyan-400 transition-colors hidden sm:block">
            <Video className="w-5 h-5" />
          </button>
          <button className="p-2 rounded-full hover:bg-slate-800 hover:text-cyan-400 transition-colors">
            <Info className="w-5 h-5" />
          </button>
          <div className="relative">
            <button
              type="button"
              aria-label="Conversation options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              disabled={managementAction !== null}
              className="p-2 rounded-full hover:bg-slate-800 hover:text-cyan-400 transition-colors disabled:opacity-50"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-xl">
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={managementAction !== null || settingsStatus !== 'ready'}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  <Eraser className="h-4 w-4 text-slate-400" />
                  {managementAction === 'clear' ? 'Clearing…' : 'Clear chat history'}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConversation}
                  disabled={managementAction !== null || settingsStatus !== 'ready'}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-rose-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {managementAction === 'delete' ? 'Deleting…' : 'Delete conversation for me'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Chat Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar z-10"
      >
        {settingsStatus && settingsStatus !== 'ready' && (
          <p role="status" className="text-[11px] text-slate-500 sm:hidden">
            {settingsStatus === 'loading' ? 'Syncing chat options…' : 'Chat options are temporarily unavailable.'}
          </p>
        )}
        {actionNotice && (
          <p role={actionNotice.type === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-xs ${actionNotice.type === 'error' ? 'border border-rose-700/40 bg-rose-950/30 text-rose-300' : 'border border-emerald-700/40 bg-emerald-950/30 text-emerald-300'}`}>
            {actionNotice.text}
          </p>
        )}
        {messages.map((msg) => {
          const isMe = msg.senderId === (currentUser?.id || currentUser?.uid);
          const msgTime = msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Sending...";
          
          return (
            <MotionDiv
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              key={msg.id} 
              className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
            >
              {!isMe && (
                <ReliableImage
                  src={activeChat.user?.profileImage || activeChat.user?.avatar || getAvatarFallback(activeChat.user?.username)} 
                  alt="avatar" 
                  fallbackSrc="/c.jpg"
                  fallbackKind="avatar"
                  className="w-7 h-7 rounded-full object-cover mr-2 self-end mb-1 border border-slate-700"
                />
              )}
              <div className={`flex flex-col max-w-[75%] sm:max-w-[65%] ${isMe ? 'items-end' : 'items-start'}`}>
                <div 
                  className={`px-4 py-2.5 rounded-2xl text-sm shadow-sm ${
                    isMe 
                      ? 'bg-cyan-600 text-white rounded-br-sm shadow-[0_2px_10px_rgba(8,145,178,0.2)]' 
                      : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-bl-sm shadow-[0_2px_10px_rgba(0,0,0,0.2)]'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-slate-500 mt-1 px-1">{msgTime}</span>
              </div>
            </MotionDiv>
          );
        })}
      </div>

      {/* Chat Input */}
      <div className="p-3 sm:p-4 bg-slate-900 border-t border-slate-800/80 z-10 pb-6 sm:pb-4">
        <form onSubmit={handleSendMessage} className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
          {sendError && (
            <p role="alert" className="w-full text-xs text-rose-400 sm:order-2">
              {sendError}
            </p>
          )}
          <div className="flex-1 flex items-center bg-slate-950/80 border border-slate-700/80 rounded-full px-3 py-1.5 focus-within:ring-1 focus-within:ring-cyan-500 focus-within:border-cyan-500 transition-all w-full">
            <button type="button" className="p-1.5 text-slate-400 hover:text-cyan-400 transition-colors rounded-full flex-shrink-0">
              <Smile className="w-5 h-5" />
            </button>
            <input 
              type="text" 
              value={messageInput}
              onChange={(e) => {
                setMessageInput(e.target.value);
                if (sendError) setSendError("");
              }}
              disabled={isSending}
              placeholder="Type a transmission..." 
              className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-500 focus:outline-none px-2 py-1.5 w-full min-w-0"
            />
            <div className="flex items-center gap-1 flex-shrink-0">
              <button type="button" className="p-1.5 text-slate-400 hover:text-cyan-400 transition-colors rounded-full">
                <Mic className="w-5 h-5" />
              </button>
              <button type="button" className="p-1.5 text-slate-400 hover:text-cyan-400 transition-colors rounded-full">
                <ImageIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          {messageInput.trim() ? (
            <button 
              type="submit" 
              disabled={isSending || !messageInput.trim()}
              aria-label={isSending ? "Sending message" : "Send message"}
              className="p-3 rounded-full bg-cyan-500 text-slate-950 hover:bg-cyan-400 hover:shadow-[0_0_12px_rgba(34,211,238,0.5)] transition-all flex-shrink-0 disabled:cursor-wait disabled:opacity-60"
            >
              {isSending ? <span className="text-xs font-semibold">Sending…</span> : <Send className="w-5 h-5" />}
            </button>
          ) : (
            <div className="p-3 bg-transparent w-11"></div> 
          )}
        </form>
      </div>
    </div>
  );
}
