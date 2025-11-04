const express = require('express');
const { run, get, all } = require('../db/init');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// GET /api/messages/threads - Get all message threads for user
router.get('/threads', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const threads = await all(`
      SELECT 
        m.thread_id,
        MAX(m.created_at) as last_message_at,
        (SELECT content FROM messages WHERE thread_id = m.thread_id ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT COUNT(*) FROM messages WHERE thread_id = m.thread_id AND recipient_id = ? AND read = 0) as unread_count,
        CASE 
          WHEN m.sender_id = ? THEN m.recipient_id 
          ELSE m.sender_id 
        END as other_user_id,
        u.name as other_user_name,
        u.username as other_user_username,
        u.avatar as other_user_avatar
      FROM messages m
      JOIN users u ON (
        CASE 
          WHEN m.sender_id = ? THEN m.recipient_id 
          ELSE m.sender_id 
        END = u.id
      )
      WHERE m.sender_id = ? OR m.recipient_id = ?
      GROUP BY m.thread_id, other_user_id
      ORDER BY last_message_at DESC
    `, [userId, userId, userId, userId, userId]);

    res.json({ threads });
  } catch (error) {
    console.error('Get threads error:', error);
    res.status(500).json({ error: 'Failed to fetch threads' });
  }
});

// GET /api/messages/thread/:threadId - Get messages in a thread
router.get('/thread/:threadId', authMiddleware, async (req, res) => {
  try {
    const { threadId } = req.params;
    const userId = req.user.userId;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const messages = await all(`
      SELECT 
        m.*,
        u.name as sender_name,
        u.username as sender_username,
        u.avatar as sender_avatar
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.thread_id = ? AND (m.sender_id = ? OR m.recipient_id = ?)
      ORDER BY m.created_at ASC
      LIMIT ? OFFSET ?
    `, [threadId, userId, userId, limit, offset]);

    res.json({ messages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// POST /api/messages/send - Send a message (HTTP fallback, prefer socket)
router.post('/send', authMiddleware, async (req, res) => {
  try {
    const { recipientId, content } = req.body;
    console.log('📨 Incoming send request:', req.body);

    const senderId = req.user.userId;

    if (!recipientId || !content) {
      return res.status(400).json({ error: 'Recipient and content are required' });
    }

    // Generate thread ID (consistent ordering)
    const threadId = [senderId, recipientId].sort().join('_');

    const result = await run(
      'INSERT INTO messages (thread_id, sender_id, recipient_id, content) VALUES (?, ?, ?, ?)',
      [threadId, senderId, recipientId, content]
    );

    const message = await get(`
      SELECT 
        m.*,
        u.name as sender_name,
        u.username as sender_username,
        u.avatar as sender_avatar
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.id = ?
    `, [result.id]);

    // Emit socket event if available
    if (req.app.io) {
      req.app.io.to(`thread_${threadId}`).emit('message:new', message);
      req.app.io.to(`user_${recipientId}`).emit('message:notification', {
        threadId,
        message
      });
    }

    res.status(201).json({ message });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// PUT /api/messages/thread/:threadId/read - Mark thread as read
router.put('/thread/:threadId/read', authMiddleware, async (req, res) => {
  try {
    const { threadId } = req.params;
    const userId = req.user.userId;

    await run(
      'UPDATE messages SET read = 1 WHERE thread_id = ? AND recipient_id = ? AND read = 0',
      [threadId, userId]
    );

    res.json({ message: 'Messages marked as read' });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
});

// GET /api/messages/contacts - Get list of users to start conversation
router.get('/contacts', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const search = req.query.search || '';

    const users = await all(`
      SELECT id, name, username, avatar, course, year
      FROM users
      WHERE id != ? AND (name LIKE ? OR username LIKE ?)
      ORDER BY name
      LIMIT 50
    `, [userId, `%${search}%`, `%${search}%`]);

    res.json({ users });
  } catch (error) {
    console.error('Get contacts error:', error);
    res.status(500).json({ error: 'Failed to fetch contacts' });
  }
});

module.exports = router;