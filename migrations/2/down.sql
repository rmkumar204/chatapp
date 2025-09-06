
-- Drop indexes in reverse order
DROP INDEX idx_call_sessions_conversation;
DROP INDEX idx_typing_conversation;
DROP INDEX idx_conversation_messages_msg;
DROP INDEX idx_conversation_messages_conv;
DROP INDEX idx_conversations_users;

-- Drop tables in reverse order
DROP TABLE call_sessions;
DROP TABLE typing_indicators;
DROP TABLE conversation_messages;
DROP TABLE conversations;
