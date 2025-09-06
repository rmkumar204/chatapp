import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useAuth } from '@getmocha/users-service/react';
import { ArrowLeft, Send, Phone, Video, MoreVertical, Loader2 } from 'lucide-react';
import type { MessageWithUser } from '@/shared/types';

export default function Chat() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { user, isPending } = useAuth();
  const navigate = useNavigate();
  
  const [messages, setMessages] = useState<MessageWithUser[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [otherUserTyping, setOtherUserTyping] = useState(false);
  const [otherUserName, setOtherUserName] = useState('');
  const [otherUserPicture, setOtherUserPicture] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  const fetchConversationData = useCallback(async () => {
    if (!conversationId) return;
    
    try {
      const response = await fetch('/api/conversations');
      if (response.ok) {
        const conversations = await response.json();
        const currentConv = conversations.find((c: any) => c.id === parseInt(conversationId));
        if (currentConv) {
          setOtherUserName(currentConv.other_user_name);
          setOtherUserPicture(currentConv.other_user_picture);
        }
      }
    } catch (error) {
      console.error('Failed to fetch conversation data:', error);
    }
  }, [conversationId]);

  const fetchMessages = useCallback(async () => {
    if (!conversationId) return;
    
    try {
      const response = await fetch(`/api/conversations/${conversationId}/messages`);
      if (response.ok) {
        const data = await response.json();
        setMessages(data);
      } else if (response.status === 404) {
        navigate('/conversations');
      }
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, navigate]);

  const checkTypingStatus = useCallback(async () => {
    if (!conversationId) return;
    
    try {
      const response = await fetch(`/api/conversations/${conversationId}/typing`);
      if (response.ok) {
        const typingIndicators = await response.json();
        setOtherUserTyping(typingIndicators.length > 0);
      }
    } catch (error) {
      console.error('Failed to check typing status:', error);
    }
  }, [conversationId]);

  useEffect(() => {
    if (!isPending && !user) {
      navigate('/');
      return;
    }

    if (user && conversationId) {
      fetchConversationData();
      fetchMessages();
      
      // Set up polling for typing indicators
      const typingInterval = setInterval(checkTypingStatus, 2000);
      return () => clearInterval(typingInterval);
    }
  }, [user, isPending, conversationId, navigate, fetchConversationData, fetchMessages, checkTypingStatus]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || isSending || !conversationId) return;

    setIsSending(true);
    try {
      const response = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: newMessage.trim(),
          conversation_id: parseInt(conversationId),
        }),
      });

      if (response.ok) {
        const message = await response.json();
        setMessages(prev => [...prev, message]);
        setNewMessage('');
        
        // Stop typing indicator
        updateTypingStatus(false);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setIsSending(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
    
    // Handle typing indicator
    if (!isTyping && e.target.value.trim()) {
      setIsTyping(true);
      updateTypingStatus(true);
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set new timeout to stop typing indicator
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      updateTypingStatus(false);
    }, 3000);
  };

  const updateTypingStatus = async (typing: boolean) => {
    if (!conversationId) return;
    
    try {
      await fetch(`/api/conversations/${conversationId}/typing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          conversation_id: parseInt(conversationId),
          is_typing: typing,
        }),
      });
    } catch (error) {
      console.error('Failed to update typing status:', error);
    }
  };

  const startCall = async (callType: 'audio' | 'video') => {
    if (!conversationId) return;
    
    try {
      const response = await fetch(`/api/conversations/${conversationId}/calls`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          conversation_id: parseInt(conversationId),
          call_type: callType,
        }),
      });

      if (response.ok) {
        // TODO: Implement WebRTC call logic
        alert(`${callType === 'audio' ? 'Audio' : 'Video'} calling feature coming soon!`);
      }
    } catch (error) {
      console.error('Failed to start call:', error);
    }
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString();
    }
  };

  const shouldShowDateSeparator = (currentMsg: MessageWithUser, index: number) => {
    if (index === 0) return true;
    const prevMsg = messages[index - 1];
    const currentDate = new Date(currentMsg.created_at).toDateString();
    const prevDate = new Date(prevMsg.created_at).toDateString();
    return currentDate !== prevDate;
  };

  if (isPending || !user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="animate-pulse">
          <div className="w-12 h-12 bg-blue-500 rounded-full"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-white/20 px-4 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/conversations')}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <div className="flex items-center space-x-3">
            {otherUserPicture ? (
              <img
                src={otherUserPicture}
                alt={otherUserName}
                className="w-12 h-12 rounded-full"
              />
            ) : (
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center">
                <span className="text-lg font-semibold text-white">
                  {otherUserName.charAt(0).toUpperCase()}
                </span>
              </div>
            )}
            
            <div>
              <h1 className="text-lg font-semibold text-gray-900">
                {otherUserName || 'Loading...'}
              </h1>
              {otherUserTyping && (
                <div className="flex items-center space-x-1 text-sm text-blue-600">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                  <span>typing...</span>
                </div>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={() => startCall('audio')}
            className="p-3 text-gray-500 hover:text-green-600 hover:bg-green-50 rounded-xl transition-colors"
            title="Voice call"
          >
            <Phone className="w-5 h-5" />
          </button>
          
          <button
            onClick={() => startCall('video')}
            className="p-3 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
            title="Video call"
          >
            <Video className="w-5 h-5" />
          </button>
          
          <button className="p-3 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex space-x-3 animate-pulse">
                <div className="w-10 h-10 bg-gray-200 rounded-full"></div>
                <div className="flex-1">
                  <div className="h-4 bg-gray-200 rounded mb-2 w-1/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-gray-500 mb-4">No messages yet</div>
            <p className="text-sm text-gray-400">Send the first message to start your conversation!</p>
          </div>
        ) : (
          <div className="space-y-4 max-w-4xl mx-auto">
            {messages.map((message, index) => (
              <div key={message.id}>
                {shouldShowDateSeparator(message, index) && (
                  <div className="flex items-center justify-center my-6">
                    <div className="bg-white/60 backdrop-blur-sm px-4 py-2 rounded-full text-sm text-gray-600 border border-white/20">
                      {formatDate(message.created_at)}
                    </div>
                  </div>
                )}
                
                <div className={`flex space-x-3 ${message.user_id === user.id ? 'flex-row-reverse space-x-reverse' : ''}`}>
                  {message.user_id !== user.id && (
                    <div className="flex-shrink-0">
                      {otherUserPicture ? (
                        <img
                          src={otherUserPicture}
                          alt={message.user_name}
                          className="w-10 h-10 rounded-full"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center">
                          <span className="text-sm font-medium text-white">
                            {message.user_name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  
                  <div className={`flex-1 max-w-xs md:max-w-md lg:max-w-lg ${message.user_id === user.id ? 'text-right' : ''}`}>
                    {message.user_id !== user.id && (
                      <div className="flex items-center space-x-2 mb-1">
                        <span className="text-sm font-medium text-gray-900">{message.user_name}</span>
                        <span className="text-xs text-gray-500">{formatTime(message.created_at)}</span>
                      </div>
                    )}
                    
                    <div className={`inline-block px-4 py-3 rounded-2xl ${
                      message.user_id === user.id
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                        : 'bg-white/80 backdrop-blur-sm text-gray-900 border border-white/20'
                    }`}>
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    </div>
                    
                    {message.user_id === user.id && (
                      <div className="mt-1">
                        <span className="text-xs text-gray-500">{formatTime(message.created_at)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Message Input */}
      <div className="bg-white/80 backdrop-blur-sm border-t border-white/20 px-4 py-4">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto">
          <div className="flex space-x-4">
            <input
              type="text"
              value={newMessage}
              onChange={handleInputChange}
              placeholder="Type your message..."
              className="flex-1 px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/20 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              maxLength={2000}
            />
            <button
              type="submit"
              disabled={!newMessage.trim() || isSending}
              className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-gray-300 disabled:to-gray-300 text-white rounded-xl transition-all disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isSending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
              <span className="hidden sm:inline">{isSending ? 'Sending...' : 'Send'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
