import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Edit, Trash2 } from 'lucide-react';
import { getUsersByIds, getAvatarFallback } from '../../services/userService';
import { getOrCreateChat } from '../../services/chatService';
import { hideChatForMe } from '../../services/chatSettingsService';
import { useAuth } from '../../hooks/useAuth';
import ReliableImage from '../Utils/ReliableImage';

export default function ChatList({ chats, existingChats = chats, loading, error, searchQuery, setSearchQuery, activeChatId, setActiveChatId, onChatHidden, currentUserId }) {
  const { currentUser } = useAuth();
  const [hiddenSuggestionIds, setHiddenSuggestionIds] = useState([]);
  const [openingUserId, setOpeningUserId] = useState(null);
  const [suggestionActionError, setSuggestionActionError] = useState('');
  const [deletingChatId, setDeletingChatId] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState(null);
  const [suggestionProfiles, setSuggestionProfiles] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState('');
  const profileCacheRef = useRef(new Map());
  const profileRequestsRef = useRef(new Map());

  const existingChatUserIds = useMemo(() => {
    const ids = new Set();
    existingChats.forEach((chat) => {
      const participants = Array.isArray(chat.participants)
        ? chat.participants
        : chat.otherId ? [chat.otherId] : [];
      participants.forEach((participantId) => {
        if (participantId !== currentUserId) ids.add(participantId);
      });
    });
    return ids;
  }, [existingChats, currentUserId]);

  const suggestionIds = useMemo(() => {
    const followingIds = Array.isArray(currentUser?.following) ? currentUser.following : [];
    return followingIds
      .filter((id) => id && id !== currentUserId
        && !existingChatUserIds.has(id)
        && !hiddenSuggestionIds.includes(id))
      .slice(0, 5);
  }, [currentUser?.following, currentUserId, existingChatUserIds, hiddenSuggestionIds]);

  useEffect(() => {
    let active = true;
    const uncachedIds = suggestionIds.filter((id) =>
      !profileCacheRef.current.has(id) && !profileRequestsRef.current.has(id)
    );

    setSuggestionsError('');
    if (suggestionIds.length === 0) {
      setSuggestionProfiles([]);
      setSuggestionsLoading(false);
      return () => { active = false; };
    }

    if (uncachedIds.length > 0) {
      const request = getUsersByIds(uncachedIds, { throwOnError: true })
        .then((profiles) => {
        const profilesById = new Map(profiles.map((profile) => [profile.uid, profile]));
        uncachedIds.forEach((id) => {
          profileCacheRef.current.set(id, profilesById.get(id) || null);
        });
        })
        .finally(() => {
          uncachedIds.forEach((id) => profileRequestsRef.current.delete(id));
        });

      uncachedIds.forEach((id) => profileRequestsRef.current.set(id, request));
    }

    setSuggestionsLoading(true);
    Promise.all(suggestionIds.map((id) => profileRequestsRef.current.get(id)))
      .then(() => {
        if (!active) return;
        setSuggestionProfiles(suggestionIds
          .map((id) => profileCacheRef.current.get(id))
          .filter(Boolean));
      })
      .catch((fetchError) => {
        console.error('Failed to load new chat connections:', fetchError);
        if (active) setSuggestionsError('Could not load new connections. Please try again.');
      })
      .finally(() => {
        if (active) setSuggestionsLoading(false);
      });

    return () => { active = false; };
  }, [suggestionIds]);

  const handleStartChat = async (targetUserId) => {
    if (!currentUserId || openingUserId) return;

    setOpeningUserId(targetUserId);
    setSuggestionActionError('');
    setHiddenSuggestionIds((ids) => [...ids, targetUserId]);
    try {
      const chatId = await getOrCreateChat(currentUserId, targetUserId);
      setActiveChatId(chatId);
    } catch (startError) {
      console.error('Failed to open new connection:', startError);
      setHiddenSuggestionIds((ids) => ids.filter((id) => id !== targetUserId));
      setSuggestionActionError('Could not open that conversation. Please try again.');
    } finally {
      setOpeningUserId(null);
    }
  };

  const handleDeleteConversation = async (event, chat) => {
    event.stopPropagation();
    if (deletingChatId || chat.settingsStatus !== 'ready') return;

    const displayName = chat.user?.name || chat.user?.username || 'this person';
    if (!window.confirm(`Delete your conversation with ${displayName}? Shared messages will remain, and a new message can make it reappear.`)) {
      return;
    }

    setDeletingChatId(chat.id);
    setDeleteNotice(null);
    try {
      await hideChatForMe(chat.id);
      setDeleteNotice({ type: 'success', text: 'Conversation deleted for you.' });
      onChatHidden?.(chat.id);
    } catch (deleteError) {
      console.error('Failed to delete conversation for current user:', deleteError);
      setDeleteNotice({ type: 'error', text: 'Could not delete this conversation. It is still available in your list.' });
    } finally {
      setDeletingChatId(null);
    }
  };

  return (
    <div className={`w-full sm:w-80 lg:w-96 flex flex-col border-r border-slate-800/60 bg-slate-900/50 backdrop-blur-md transition-all duration-300 ${activeChatId ? 'hidden sm:flex' : 'flex'}`}>
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-white tracking-wide">Messages</h2>
          {/* We'll implement real unread counts in Step 8, showing placeholder for now */}
          {chats.some(c => c.unreadCount?.[currentUserId] > 0) && (
            <span className="bg-rose-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-[0_0_8px_rgba(244,63,94,0.6)]">!</span>
          )}
        </div>
        <button className="p-2 rounded-full hover:bg-slate-800 text-slate-400 hover:text-cyan-400 transition-colors">
          <Edit className="w-5 h-5" />
        </button>
      </div>

      {/* Search Bar */}
      <div className="p-4">
        <div className="relative group">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
          <input 
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search players..." 
            className="w-full bg-slate-950/50 border border-slate-800 text-sm rounded-full py-2.5 pl-10 pr-4 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 focus:shadow-[0_0_10px_rgba(34,211,238,0.2)] transition-all"
          />
        </div>
      </div>

      {/* New connections */}
      <section className="px-4 pb-3" aria-label="New connections">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">New connections</h3>
        {suggestionsLoading ? (
          <p className="py-2 text-xs text-slate-500" role="status">Loading people you follow…</p>
        ) : suggestionsError ? (
          <p className="py-2 text-xs text-rose-400" role="alert">{suggestionsError}</p>
        ) : suggestionProfiles.length > 0 ? (
          <div className="flex gap-3 overflow-x-auto pb-1 custom-scrollbar" aria-label="People you follow without a conversation">
            {suggestionProfiles.map((profile) => {
              const displayName = profile.name || profile.username || 'Unknown User';
              return (
                <button
                  key={profile.uid}
                  type="button"
                  onClick={() => handleStartChat(profile.uid)}
                  disabled={openingUserId !== null}
                  aria-label={`Start a conversation with ${displayName}`}
                  className="flex w-16 flex-shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center transition-colors hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-wait disabled:opacity-60"
                >
                  <ReliableImage
                    src={profile.profileImage || profile.avatar || getAvatarFallback(profile.username || profile.uid)}
                    alt=""
                    fallbackSrc="/c.jpg"
                    fallbackKind="avatar"
                    className="h-11 w-11 rounded-full border border-slate-700 object-cover"
                  />
                  <span className="w-full truncate text-[11px] text-slate-300">{displayName}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-2 text-xs text-slate-500">No new connections to message.</p>
        )}
        {suggestionActionError && <p className="mt-1 text-xs text-rose-400" role="alert">{suggestionActionError}</p>}
      </section>

      {deleteNotice && (
        <p role={deleteNotice.type === 'error' ? 'alert' : 'status'} className={`mx-4 mb-2 rounded-lg px-3 py-2 text-xs ${deleteNotice.type === 'error' ? 'border border-rose-700/40 bg-rose-950/30 text-rose-300' : 'border border-emerald-700/40 bg-emerald-950/30 text-emerald-300'}`}>
          {deleteNotice.text}
        </p>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3 opacity-50">
            <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs font-mono tracking-widest text-cyan-500/50 uppercase">Syncing...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-rose-500 text-xs font-medium">{error}</div>
        ) : chats.length === 0 ? (
          <div className="p-8 text-center text-slate-600 text-sm font-medium">
            {searchQuery ? "No matches found." : "No active transmissions."}
          </div>
        ) : (
          chats.map((chat) => {
            const lastTime = chat.updatedAt?.toDate ? chat.updatedAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "";
            const unreadCount = chat.unreadCount?.[currentUserId] || 0;
            
            return (
              <div 
                key={chat.id}
                onClick={() => setActiveChatId(chat.id)}
                className={`p-3 sm:p-4 flex items-center gap-3 cursor-pointer transition-colors border-l-2 ${
                  activeChatId === chat.id 
                    ? 'bg-slate-800/80 border-cyan-500 shadow-[inset_0_0_20px_rgba(34,211,238,0.05)]' 
                    : 'border-transparent hover:bg-slate-800/40 hover:border-slate-700'
                }`}
              >
                <div className="relative flex-shrink-0 group">
                  <ReliableImage
                    src={chat.user?.profileImage || chat.user?.avatar} 
                    alt={chat.user?.name} 
                    fallbackSrc="/c.jpg"
                    fallbackKind="avatar"
                    className={`w-12 h-12 rounded-full object-cover border-2 transition-all ${
                      activeChatId === chat.id ? 'border-cyan-500 shadow-[0_0_10px_rgba(34,211,238,0.4)]' : 'border-transparent group-hover:border-slate-600'
                    }`}
                  />
                  {chat.user?.online && (
                    <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 border-2 border-slate-900 rounded-full shadow-[0_0_5px_rgba(34,197,94,0.6)]"></span>
                  )}
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline mb-0.5">
                    <h3 className={`text-sm font-bold truncate ${activeChatId === chat.id ? 'text-cyan-50' : 'text-slate-200'}`}>
                      {chat.user?.name}
                    </h3>
                    <span className={`text-[10px] font-mono flex-shrink-0 ml-2 ${unreadCount > 0 ? 'text-cyan-400 font-bold' : 'text-slate-500'}`}>
                      {lastTime}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <p className={`text-sm truncate ${unreadCount > 0 ? 'text-slate-300 font-semibold' : 'text-slate-500'}`}>
                      {chat.lastMessage || "Start a transmission..."}
                    </p>
                    <button
                      type="button"
                      aria-label={`Delete conversation with ${chat.user?.name || chat.user?.username || 'this person'} for me`}
                      title={chat.settingsStatus === 'ready' ? 'Delete conversation for me' : 'Chat options are temporarily unavailable'}
                      disabled={deletingChatId !== null || chat.settingsStatus !== 'ready'}
                      onClick={(event) => handleDeleteConversation(event, chat)}
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-rose-950/50 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-wait disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {unreadCount > 0 && (
                      <span className="w-5 h-5 flex-shrink-0 bg-cyan-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-[0_0_5px_rgba(34,211,238,0.5)]">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  {chat.settingsStatus === 'error' && (
                    <p role="status" className="mt-1 text-[11px] text-slate-500">Chat options are temporarily unavailable.</p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
