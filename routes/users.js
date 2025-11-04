const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { run, get, all } = require('../db/init');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Configure multer for avatar uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/avatars');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'avatar-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// GET /api/users/:id - Get user profile
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await get(
      'SELECT id, name, username, course, year, avatar, bio, created_at FROM users WHERE id = ?',
      [req.params.id]
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get user's post count
    const postStats = await get(
      'SELECT COUNT(*) as post_count FROM posts WHERE user_id = ?',
      [req.params.id]
    );

    res.json({ 
      user: {
        ...user,
        post_count: postStats.post_count
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// GET /api/users/:id/posts - Get user's posts
router.get('/:id/posts', authMiddleware, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    const posts = await all(`
      SELECT 
        p.*,
        u.name as user_name,
        u.username,
        u.avatar as user_avatar,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comments_count,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id AND user_id = ?) as user_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `, [req.user.userId, req.params.id, limit, offset]);

    res.json({ posts });
  } catch (error) {
    console.error('Get user posts error:', error);
    res.status(500).json({ error: 'Failed to fetch user posts' });
  }
});

// PUT /api/users/profile - Update own profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, course, year, bio } = req.body;
    const userId = req.user.userId;

    const updates = [];
    const params = [];

    if (name !== undefined) {
      updates.push('name = ?');
      params.push(name);
    }
    if (course !== undefined) {
      updates.push('course = ?');
      params.push(course);
    }
    if (year !== undefined) {
      updates.push('year = ?');
      params.push(year);
    }
    if (bio !== undefined) {
      updates.push('bio = ?');
      params.push(bio);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    params.push(userId);

    await run(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    const user = await get(
      'SELECT id, name, username, course, year, avatar, bio FROM users WHERE id = ?',
      [userId]
    );

    res.json({ user });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// POST /api/users/avatar - Upload avatar
router.post('/avatar', authMiddleware, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const userId = req.user.userId;
    const avatarPath = `/uploads/avatars/${req.file.filename}`;

    // Delete old avatar if exists
    const oldUser = await get('SELECT avatar FROM users WHERE id = ?', [userId]);
    if (oldUser.avatar) {
      const oldPath = path.join(__dirname, '..', oldUser.avatar);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    await run('UPDATE users SET avatar = ? WHERE id = ?', [avatarPath, userId]);

    res.json({ avatar: avatarPath });
  } catch (error) {
    console.error('Upload avatar error:', error);
    res.status(500).json({ error: 'Failed to upload avatar' });
  }
});

// GET /api/users/search - Search users
router.get('/', authMiddleware, async (req, res) => {
  try {
    const search = req.query.q || '';
    const limit = parseInt(req.query.limit) || 20;

    const users = await all(`
      SELECT id, name, username, avatar, course, year
      FROM users
      WHERE (name LIKE ? OR username LIKE ?) AND id != ?
      ORDER BY name
      LIMIT ?
    `, [`%${search}%`, `%${search}%`, req.user.userId, limit]);

    res.json({ users });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Failed to search users' });
  }
});

module.exports = router;