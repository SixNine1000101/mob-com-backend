const express = require('express');
const cors = require('cors');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');
require('dotenv').config();

const db = require('./db/init');
const authRoutes = require('./routes/auth');
const postsRoutes = require('./routes/posts');
const forumRoutes = require('./routes/forum');
const messagesRoutes = require('./routes/messages');
const usersRoutes = require('./routes/users');
const socketHandlers = require('./socket/handlers');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static file serving for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/forum', forumRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/users', usersRoutes);

// Socket.IO connection
socketHandlers(io);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║  Campus Social Network - Backend Server                   ║
╚═══════════════════════════════════════════════════════════╝

✓ Server running on: http://0.0.0.0:${PORT}
✓ Access from LAN:   http://10.171.254.82:${PORT}
✓ Socket.IO ready for real-time communication
✓ SQLite database initialized

Press Ctrl+C to stop the server
  `);
});

module.exports = { app, io };