const express = require('express');
const { run, get, all } = require('../db/init');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// GET /api/forum - Get all forum posts
router.get('/', authMiddleware, async (req, res) => {
  try {
    const category = req.query.category;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    let query = `
      SELECT 
        fp.*,
        CASE WHEN fp.anonymous = 1 THEN 'Anonymous' ELSE u.name END as author_name,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.username END as author_username,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.avatar END as author_avatar,
        (SELECT COUNT(*) FROM forum_comments WHERE forum_post_id = fp.id) as comments_count
      FROM forum_posts fp
      LEFT JOIN users u ON fp.user_id = u.id
    `;

    const params = [];

    if (category) {
      query += ' WHERE fp.category = ?';
      params.push(category);
    }

    query += ' ORDER BY fp.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const posts = await all(query, params);

    res.json({ posts });
  } catch (error) {
    console.error('Get forum posts error:', error);
    res.status(500).json({ error: 'Failed to fetch forum posts' });
  }
});

// GET /api/forum/:id - Get single forum post with comments
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const post = await get(`
      SELECT 
        fp.*,
        CASE WHEN fp.anonymous = 1 THEN 'Anonymous' ELSE u.name END as author_name,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.username END as author_username,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.avatar END as author_avatar
      FROM forum_posts fp
      LEFT JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [req.params.id]);

    if (!post) {
      return res.status(404).json({ error: 'Forum post not found' });
    }

    const comments = await all(`
      SELECT 
        fc.*,
        CASE WHEN fc.anonymous = 1 THEN 'Anonymous' ELSE u.name END as author_name,
        CASE WHEN fc.anonymous = 1 THEN NULL ELSE u.username END as author_username,
        CASE WHEN fc.anonymous = 1 THEN NULL ELSE u.avatar END as author_avatar
      FROM forum_comments fc
      LEFT JOIN users u ON fc.user_id = u.id
      WHERE fc.forum_post_id = ?
      ORDER BY fc.created_at ASC
    `, [req.params.id]);

    res.json({ post, comments });
  } catch (error) {
    console.error('Get forum post error:', error);
    res.status(500).json({ error: 'Failed to fetch forum post' });
  }
});

// POST /api/forum - Create new forum post
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { category, title, content, anonymous } = req.body;
    const userId = req.user.userId;

    if (!category || !title || !content) {
      return res.status(400).json({ error: 'Category, title, and content are required' });
    }

    const isAnonymous = anonymous === true || anonymous === 'true';

    const result = await run(
      'INSERT INTO forum_posts (user_id, category, title, content, anonymous) VALUES (?, ?, ?, ?, ?)',
      [userId, category, title, content, isAnonymous ? 1 : 0]
    );

    const post = await get(`
      SELECT 
        fp.*,
        CASE WHEN fp.anonymous = 1 THEN 'Anonymous' ELSE u.name END as author_name,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.username END as author_username,
        CASE WHEN fp.anonymous = 1 THEN NULL ELSE u.avatar END as author_avatar,
        0 as comments_count
      FROM forum_posts fp
      LEFT JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [result.id]);

    // Emit socket event
    if (req.app.io) {
      req.app.io.emit('new_forum_post', post);
    }

    res.status(201).json({ post });
  } catch (error) {
    console.error('Create forum post error:', error);
    res.status(500).json({ error: 'Failed to create forum post' });
  }
});

// POST /api/forum/:id/comments - Add comment to forum post
router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const { content, anonymous } = req.body;
    const forumPostId = req.params.id;
    const userId = req.user.userId;

    if (!content) {
      return res.status(400).json({ error: 'Content is required' });
    }

    const isAnonymous = anonymous === true || anonymous === 'true';

    const result = await run(
      'INSERT INTO forum_comments (forum_post_id, user_id, content, anonymous) VALUES (?, ?, ?, ?)',
      [forumPostId, userId, content, isAnonymous ? 1 : 0]
    );

    const comment = await get(`
      SELECT 
        fc.*,
        CASE WHEN fc.anonymous = 1 THEN 'Anonymous' ELSE u.name END as author_name,
        CASE WHEN fc.anonymous = 1 THEN NULL ELSE u.username END as author_username,
        CASE WHEN fc.anonymous = 1 THEN NULL ELSE u.avatar END as author_avatar
      FROM forum_comments fc
      LEFT JOIN users u ON fc.user_id = u.id
      WHERE fc.id = ?
    `, [result.id]);

    // Emit socket event
    if (req.app.io) {
      req.app.io.emit('new_forum_comment', { forumPostId, comment });
    }

    res.status(201).json({ comment });
  } catch (error) {
    console.error('Create forum comment error:', error);
    res.status(500).json({ error: 'Failed to create comment' });
  }
});

// POST /api/forum/:id/vote - Vote on forum post
router.post('/:id/vote', authMiddleware, async (req, res) => {
  try {
    const { direction } = req.body; // 'up' or 'down'
    const forumPostId = req.params.id;

    if (!['up', 'down'].includes(direction)) {
      return res.status(400).json({ error: 'Invalid vote direction' });
    }

    const increment = direction === 'up' ? 1 : -1;

    await run(
      'UPDATE forum_posts SET votes = votes + ? WHERE id = ?',
      [increment, forumPostId]
    );

    const post = await get('SELECT votes FROM forum_posts WHERE id = ?', [forumPostId]);

    res.json({ votes: post.votes });
  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({ error: 'Failed to vote' });
  }
});

module.exports = router;