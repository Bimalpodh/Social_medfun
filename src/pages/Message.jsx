import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ChatList from '../components/Chat/ChatList';
import ChatWindow from '../components/Chat/ChatWindow';
import { useChats } from '../hooks/useChats';
import { useAuth } from '../hooks/useAuth';
import { isConversationVisible } from '../utils/chatVisibility';

export const Message = () => {
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const { chats, loading, error } = useChats(currentUser?.id || currentUser?.uid);
  const [activeChatId, setActiveChatId] = useState(() => searchParams.get('chatId'));
  const [searchQuery, setSearchQuery] = useState("");

  if (!currentUser) return <div className="p-10 text-center text-slate-500">Initializing secure link...</div>;

  const visibleChats = chats.filter(isConversationVisible);
  const settingsLoading = chats.some((chat) => chat.settingsStatus === 'loading');
  const filteredChats = visibleChats.filter(chat =>
    chat.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    chat.user?.username?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeChat = visibleChats.find((c) => c.id === activeChatId);

  return (
    <div className="flex bg-slate-950 text-slate-200 overflow-hidden -mx-6 lg:-mx-10 -my-6 lg:-my-10 h-[calc(100vh-64px)] relative z-10 border-t border-slate-800">
      <ChatList 
        chats={filteredChats} 
        existingChats={visibleChats}
        loading={loading || settingsLoading}
        error={error}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        activeChatId={activeChat ? activeChatId : null}
        setActiveChatId={setActiveChatId}
        onChatHidden={(chatId) => setActiveChatId((selectedId) => selectedId === chatId ? null : selectedId)}
        currentUserId={currentUser.id || currentUser.uid}
      />
      <ChatWindow 
        activeChat={activeChat} 
        settingsStatus={activeChat?.settingsStatus}
        onChatHidden={(chatId) => setActiveChatId((selectedId) => selectedId === chatId ? null : selectedId)}
        onClose={() => setActiveChatId(null)}
      />
    </div>
  );
};
