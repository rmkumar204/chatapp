
DROP INDEX idx_room_messages_message_id;
DROP INDEX idx_room_messages_room_id;
DROP TABLE room_messages;

DROP INDEX idx_room_members_user_id;
DROP INDEX idx_room_members_room_id;
DROP TABLE room_members;

DROP INDEX idx_chat_rooms_created_by;
DROP TABLE chat_rooms;

DROP INDEX idx_messages_replied_to_id;
DROP INDEX idx_messages_created_at;
DROP INDEX idx_messages_user_id;
DROP TABLE messages;
