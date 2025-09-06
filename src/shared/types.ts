import z from "zod";

export const MessageSchema = z.object({
  id: z.number(),
  user_id: z.string(),
  content: z.string(),
  message_type: z.string().default('text'),
  replied_to_id: z.number().nullable(),
  is_edited: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ConversationSchema = z.object({
  id: z.number(),
  user1_id: z.string(),
  user2_id: z.string(),
  last_message_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const TypingIndicatorSchema = z.object({
  id: z.number(),
  conversation_id: z.number(),
  user_id: z.string(),
  is_typing: z.boolean().default(true),
  created_at: z.string(),
  updated_at: z.string(),
});

export const CallSessionSchema = z.object({
  id: z.number(),
  conversation_id: z.number(),
  caller_id: z.string(),
  callee_id: z.string(),
  call_type: z.enum(['audio', 'video']),
  status: z.enum(['initiated', 'connected', 'ended']),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const CreateMessageSchema = z.object({
  content: z.string().min(1).max(2000),
  conversation_id: z.number(),
  replied_to_id: z.number().optional(),
});

export const StartCallSchema = z.object({
  conversation_id: z.number(),
  call_type: z.enum(['audio', 'video']),
});

export const TypingStatusSchema = z.object({
  conversation_id: z.number(),
  is_typing: z.boolean(),
});

export type Message = z.infer<typeof MessageSchema>;
export type Conversation = z.infer<typeof ConversationSchema>;
export type TypingIndicator = z.infer<typeof TypingIndicatorSchema>;
export type CallSession = z.infer<typeof CallSessionSchema>;
export type CreateMessage = z.infer<typeof CreateMessageSchema>;
export type StartCall = z.infer<typeof StartCallSchema>;
export type TypingStatus = z.infer<typeof TypingStatusSchema>;

export interface MessageWithUser extends Message {
  user_name: string;
  user_picture: string | null;
}

export interface ConversationWithUser extends Conversation {
  other_user_id: string;
  other_user_name: string;
  other_user_picture: string | null;
  last_message_content: string | null;
  unread_count: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  picture: string | null;
}
