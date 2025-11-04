const { run, get } = require('../db/init');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`✓ Client connected: ${socket.id}`);

    // Store userId on socket for targeted messaging
    socket.userId = null;

    // Join user's personal room
    socket.on('join_user_room', (userId) => {
      socket.userId = userId; // ✅ Track userId on socket
      socket.join(`user_${userId}`);
      console.log(`✅ User ${userId} joined room: user_${userId}`);
      console.log(`📍 Socket ${socket.id} is now in rooms:`, Array.from(socket.rooms));
    });

    // Join message thread room
    socket.on('join_thread', (threadId) => {
      socket.join(`thread_${threadId}`);
      console.log(`✅ Socket ${socket.id} joined thread ${threadId}`);
      console.log(`📍 Socket ${socket.id} is now in rooms:`, Array.from(socket.rooms));
    });

    // Leave message thread room
    socket.on('leave_thread', (threadId) => {
      socket.leave(`thread_${threadId}`);
      console.log(`❌ Socket ${socket.id} left thread ${threadId}`);
    });

    // Send message
    socket.on('message:send', async (data) => {
      try {
        const { threadId, senderId, recipientId, content } = data;

        const result = await run(
          'INSERT INTO messages (thread_id, sender_id, recipient_id, content) VALUES (?, ?, ?, ?)',
          [threadId, senderId, recipientId, content]
        );

        const sender = await get(
          'SELECT id, name, username, avatar FROM users WHERE id = ?',
          [senderId]
        );

        const message = {
          id: result.id,
          thread_id: threadId,
          sender_id: senderId,
          recipient_id: recipientId,
          content,
          read: false,
          created_at: new Date().toISOString(),
          sender_name: sender.name,
          sender_username: sender.username,
          sender_avatar: sender.avatar
        };

        // Broadcast to thread room
        io.to(`thread_${threadId}`).emit('message:new', message);

        // Notification to recipient's personal room
        io.to(`user_${recipientId}`).emit('message:notification', {
          threadId,
          message
        });

      } catch (error) {
        console.error('Socket message error:', error);
        socket.emit('message:error', { error: 'Failed to send message' });
      }
    });

    // Typing indicators - FIXED: No duplicate listeners!
    socket.on('typing:start', (data) => {
      const { threadId, userId, userName } = data;
      console.log(`⌨️ Typing start from user ${userId} in thread ${threadId}`);

      // Emit to thread room AND include threadId
      socket.to(`thread_${threadId}`).emit('typing:start', {
        threadId,
        userId,
        userName
      });

      console.log(`   ✅ Emitted typing:start to thread_${threadId}`);
    });

    socket.on('typing:stop', (data) => {
      const { threadId, userId } = data;
      console.log(`⌨️ Typing stop from user ${userId} in thread ${threadId}`);

      // Emit to thread room AND include threadId
      socket.to(`thread_${threadId}`).emit('typing:stop', {
        threadId,
        userId
      });

      console.log(`   ✅ Emitted typing:stop to thread_${threadId}`);
    });

    // Mark messages as read
    socket.on('messages:mark_read', async (data) => {
      try {
        const { threadId, userId } = data;
        await run(
          'UPDATE messages SET read = 1 WHERE thread_id = ? AND recipient_id = ? AND read = 0',
          [threadId, userId]
        );
        io.to(`thread_${threadId}`).emit('messages:read', { threadId, userId });
      } catch (error) {
        console.error('Mark read error:', error);
      }
    });

    // ========== CALL HANDLERS ==========

    // Call: Initiate
    socket.on('call:initiate', async (data) => {
      const { threadId, callerId, recipientId, callType, callerName, callerAvatar } = data;

      console.log('📞 ========== CALL INITIATE ==========');
      console.log('   Caller ID:', callerId);
      console.log('   Recipient ID:', recipientId);
      console.log('   Thread ID:', threadId);
      console.log('   Call Type:', callType);
      console.log('   Caller Name:', callerName);
      console.log('   Socket ID:', socket.id);

      // Check which rooms the caller is in
      console.log('   Caller socket rooms:', Array.from(socket.rooms));

      // Check if recipient is connected
      const recipientRoom = `user_${recipientId}`;
      const socketsInRoom = await io.in(recipientRoom).allSockets();
      console.log(`   Sockets in ${recipientRoom}:`, Array.from(socketsInRoom));

      if (socketsInRoom.size === 0) {
        console.log('   ⚠️ WARNING: Recipient is not in their user room!');
      }

      let finalCallerName = callerName;
      let finalCallerAvatar = callerAvatar;

      if (!finalCallerName) {
        try {
          const caller = await get(
            'SELECT name, avatar FROM users WHERE id = ?',
            [callerId]
          );
          if (caller) {
            finalCallerName = caller.name;
            finalCallerAvatar = caller.avatar;
          }
        } catch (error) {
          console.error('   ❌ Error fetching caller info:', error);
        }
      }

      const emitData = {
        threadId,
        callerId,
        callType,
        callerName: finalCallerName,
        callerAvatar: finalCallerAvatar
      };

      console.log('   📤 Emitting call:incoming to:', recipientRoom);
      console.log('   📤 Emit data:', emitData);

      // Emit to recipient's personal room
      io.to(recipientRoom).emit('call:incoming', emitData);

      console.log('   ✅ Call notification emitted');
      console.log('========================================');
    });

    // Call: Signal (WebRTC signaling)
    socket.on('call:signal', (data) => {
      const { recipientId, signalData } = data;
      const senderId = signalData.senderId;

      console.log(`📡 Call signal from ${senderId} to ${recipientId}`);

      // Forward signal to recipient
      // io.to(`user_${recipientId}`).emit('call:signal', {
      //   signalData: signalData,
      //   senderId: senderId
      // });

      // ✅ FIX 1: Emit to specific room (not broadcast to sender)
      // This prevents the sender from receiving their own signals
      socket.to(`user_${recipientId}`).emit('call:signal', {
        signalData: signalData,
        senderId: senderId
      });

      console.log(`   ✅ Signal forwarded to user_${recipientId} (excluding sender)`);
    });

    // ✅ NEW: Handle call decline
    socket.on('call:decline', (data) => {
      const { callerId } = data;
      console.log(`❌ Call declined, notifying caller ${callerId}`);

      io.to(`user_${callerId}`).emit('call:declined', {
        reason: 'User declined the call'
      });

      console.log(`   ✅ Decline notification sent to user_${callerId}`);
    });

    // Call: End
    socket.on('call:end', (data) => {
      const { recipientId } = data;
      console.log(`📵 Call ended, notifying user ${recipientId}`);
      io.to(`user_${recipientId}`).emit('call:end');
      console.log(`   ✅ End call notification sent to user_${recipientId}`);
    });

    socket.on('disconnect', () => {
      console.log(`✗ Client disconnected: ${socket.id}`);
    });

    socket.on('call:cancel', (data) => {
      const { recipientId } = data;
      console.log(`🚫 Call canceled, notifying user ${recipientId}`);

      io.to(`user_${recipientId}`).emit('call:canceled', {
        reason: 'Caller canceled the call'
      });
    });
  });
}