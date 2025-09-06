import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { getCookie, setCookie } from "hono/cookie";
import {
  exchangeCodeForSessionToken,
  getOAuthRedirectUrl,
  authMiddleware,
  deleteSession,
  MOCHA_SESSION_TOKEN_COOKIE_NAME,
} from "@getmocha/users-service/backend";
import { CreateMessageSchema, StartCallSchema, TypingStatusSchema } from "@/shared/types";

const app = new Hono<{ Bindings: Env }>();

// Auth routes
app.get('/api/oauth/google/redirect_url', async (c) => {
  const redirectUrl = await getOAuthRedirectUrl('google', {
    apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
    apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
  });

  return c.json({ redirectUrl }, 200);
});

app.post("/api/sessions", async (c) => {
  const body = await c.req.json();

  if (!body.code) {
    return c.json({ error: "No authorization code provided" }, 400);
  }

  const sessionToken = await exchangeCodeForSessionToken(body.code, {
    apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
    apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
  });

  setCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: true,
    maxAge: 60 * 24 * 60 * 60, // 60 days
  });

  return c.json({ success: true }, 200);
});

app.get("/api/users/me", authMiddleware, async (c) => {
  return c.json(c.get("user"));
});

app.get('/api/logout', async (c) => {
  const sessionToken = getCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME);

  if (typeof sessionToken === 'string') {
    await deleteSession(sessionToken, {
      apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
      apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
    });
  }

  setCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME, '', {
    httpOnly: true,
    path: '/',
    sameSite: 'none',
    secure: true,
    maxAge: 0,
  });

  return c.json({ success: true }, 200);
});

// User search API
app.get("/api/users", authMiddleware, async (c) => {
  const search = c.req.query('search') || '';
  const user = c.get("user")!;

  // Mock user search - in production, this would query your users table
  const mockUsers = [
    { id: 'user1', name: 'Alice Johnson', email: 'alice@example.com', picture: 'https://images.unsplash.com/photo-1494790108755-2616b612b786?w=150' },
    { id: 'user2', name: 'Bob Smith', email: 'bob@example.com', picture: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150' },
    { id: 'user3', name: 'Carol Davis', email: 'carol@example.com', picture: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150' },
    { id: 'user4', name: 'David Wilson', email: 'david@example.com', picture: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150' }
  ].filter(u => u.id !== user.id && (
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  ));

  return c.json(mockUsers);
});

// Conversations API
app.get("/api/conversations", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const { results } = await c.env.DB.prepare(`
    SELECT 
      c.*,
      CASE 
        WHEN c.user1_id = ? THEN c.user2_id 
        ELSE c.user1_id 
      END as other_user_id,
      m.content as last_message_content,
      0 as unread_count
    FROM conversations c
    LEFT JOIN conversation_messages cm ON c.id = cm.conversation_id
    LEFT JOIN messages m ON cm.message_id = m.id
    WHERE c.user1_id = ? OR c.user2_id = ?
    GROUP BY c.id
    HAVING m.created_at = MAX(m.created_at) OR m.created_at IS NULL
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
  `).bind(user.id, user.id, user.id).all();

  // Add user details for each conversation
  const conversationsWithUsers = results.map(conv => ({
    ...conv,
    other_user_name: 'User ' + conv.other_user_id,
    other_user_picture: null
  }));

  return c.json(conversationsWithUsers);
});

app.post("/api/conversations", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const { other_user_id } = await c.req.json();

  if (!other_user_id || other_user_id === user.id) {
    return c.json({ error: "Invalid user ID" }, 400);
  }

  // Check if conversation already exists
  const existing = await c.env.DB.prepare(`
    SELECT * FROM conversations 
    WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)
  `).bind(user.id, other_user_id, other_user_id, user.id).first();

  if (existing) {
    return c.json(existing);
  }

  // Create new conversation
  const result = await c.env.DB.prepare(`
    INSERT INTO conversations (user1_id, user2_id)
    VALUES (?, ?)
  `).bind(user.id, other_user_id).run();

  if (!result.success) {
    return c.json({ error: "Failed to create conversation" }, 500);
  }

  const conversation = await c.env.DB.prepare(`
    SELECT * FROM conversations WHERE id = ?
  `).bind(result.meta.last_row_id).first();

  return c.json(conversation, 201);
});

// Messages API
app.get("/api/conversations/:conversationId/messages", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const conversationId = c.req.param('conversationId');

  // Check if user is part of conversation
  const conversation = await c.env.DB.prepare(`
    SELECT * FROM conversations 
    WHERE id = ? AND (user1_id = ? OR user2_id = ?)
  `).bind(conversationId, user.id, user.id).first();

  if (!conversation) {
    return c.json({ error: "Conversation not found" }, 404);
  }

  const { results } = await c.env.DB.prepare(`
    SELECT 
      m.*,
      CASE 
        WHEN m.user_id = ? THEN ?
        ELSE 'Other User'
      END as user_name,
      CASE 
        WHEN m.user_id = ? THEN ?
        ELSE NULL
      END as user_picture
    FROM messages m
    INNER JOIN conversation_messages cm ON m.id = cm.message_id
    WHERE cm.conversation_id = ?
    ORDER BY m.created_at ASC
    LIMIT 100
  `).bind(
    user.id, 
    user.google_user_data?.name || user.email,
    user.id,
    user.google_user_data?.picture || null,
    conversationId
  ).all();

  return c.json(results);
});

app.post("/api/conversations/:conversationId/messages", authMiddleware, zValidator('json', CreateMessageSchema), async (c) => {
  const user = c.get("user")!;
  const conversationId = c.req.param('conversationId');
  const { content, replied_to_id } = c.req.valid('json');

  // Check if user is part of conversation
  const conversation = await c.env.DB.prepare(`
    SELECT * FROM conversations 
    WHERE id = ? AND (user1_id = ? OR user2_id = ?)
  `).bind(conversationId, user.id, user.id).first();

  if (!conversation) {
    return c.json({ error: "Conversation not found" }, 404);
  }

  const messageResult = await c.env.DB.prepare(`
    INSERT INTO messages (user_id, content, replied_to_id)
    VALUES (?, ?, ?)
  `).bind(user.id, content, replied_to_id || null).run();

  if (!messageResult.success) {
    return c.json({ error: "Failed to create message" }, 500);
  }

  // Link message to conversation
  await c.env.DB.prepare(`
    INSERT INTO conversation_messages (conversation_id, message_id)
    VALUES (?, ?)
  `).bind(conversationId, messageResult.meta.last_row_id).run();

  // Update conversation last_message_at
  await c.env.DB.prepare(`
    UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?
  `).bind(conversationId).run();

  const message = await c.env.DB.prepare(`
    SELECT 
      m.*,
      ? as user_name,
      ? as user_picture
    FROM messages m
    WHERE m.id = ?
  `).bind(
    user.google_user_data?.name || user.email,
    user.google_user_data?.picture || null,
    messageResult.meta.last_row_id
  ).first();

  return c.json(message, 201);
});

// Typing indicators API
app.post("/api/conversations/:conversationId/typing", authMiddleware, zValidator('json', TypingStatusSchema), async (c) => {
  const user = c.get("user")!;
  const conversationId = c.req.param('conversationId');
  const { is_typing } = c.req.valid('json');

  if (is_typing) {
    // Upsert typing indicator
    await c.env.DB.prepare(`
      INSERT OR REPLACE INTO typing_indicators (conversation_id, user_id, is_typing)
      VALUES (?, ?, 1)
    `).bind(conversationId, user.id).run();
  } else {
    // Remove typing indicator
    await c.env.DB.prepare(`
      DELETE FROM typing_indicators WHERE conversation_id = ? AND user_id = ?
    `).bind(conversationId, user.id).run();
  }

  return c.json({ success: true });
});

app.get("/api/conversations/:conversationId/typing", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const conversationId = c.req.param('conversationId');

  const { results } = await c.env.DB.prepare(`
    SELECT * FROM typing_indicators 
    WHERE conversation_id = ? AND user_id != ? AND is_typing = 1
  `).bind(conversationId, user.id).all();

  return c.json(results);
});

// Call sessions API
app.post("/api/conversations/:conversationId/calls", authMiddleware, zValidator('json', StartCallSchema), async (c) => {
  const user = c.get("user")!;
  const conversationId = c.req.param('conversationId');
  const { call_type } = c.req.valid('json');

  // Get conversation to find the other user
  const conversation = await c.env.DB.prepare(`
    SELECT * FROM conversations 
    WHERE id = ? AND (user1_id = ? OR user2_id = ?)
  `).bind(conversationId, user.id, user.id).first();

  if (!conversation) {
    return c.json({ error: "Conversation not found" }, 404);
  }

  const calleeId = conversation.user1_id === user.id ? conversation.user2_id : conversation.user1_id;

  const result = await c.env.DB.prepare(`
    INSERT INTO call_sessions (conversation_id, caller_id, callee_id, call_type, status)
    VALUES (?, ?, ?, ?, 'initiated')
  `).bind(conversationId, user.id, calleeId, call_type).run();

  if (!result.success) {
    return c.json({ error: "Failed to start call" }, 500);
  }

  const callSession = await c.env.DB.prepare(`
    SELECT * FROM call_sessions WHERE id = ?
  `).bind(result.meta.last_row_id).first();

  return c.json(callSession, 201);
});

export default app;
