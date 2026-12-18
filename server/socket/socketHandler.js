const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { formatSafeUser } = require("../utils/formatUser");
const {
  verifyConversationMembership,
  createMessage,
  markMessageDelivered,
  markUndeliveredMessagesForUser,
  markConversationMessagesAsRead
} = require("../services/messageService");
const {
  addUserSocket,
  removeUserSocket,
  isUserOnline
} = require("./presenceStore");

const TYPING_TIMEOUT_MS = 6000;

// conversationId -> Map<userId, NodeJS.Timeout>
const activeTypingTimers = new Map();

const isValidObjectId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value);

const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.split(" ")[1]?.trim() || "";
  }

  return "";
};

const getPeerUserIds = async (userId) => {
  const conversations = await Conversation.find({
    participants: userId
  }).select("participants");

  const peerIds = new Set();
  const selfStr = String(userId);

  for (const conv of conversations) {
    for (const participantId of conv.participants) {
      const idStr = String(participantId);
      if (idStr !== selfStr) {
        peerIds.add(idStr);
      }
    }
  }

  return Array.from(peerIds);
};

const buildPresenceSnapshotForUser = async (userId) => {
  const peerIds = await getPeerUserIds(userId);
  if (peerIds.length === 0) {
    return [];
  }

  const peers = await User.find({ _id: { $in: peerIds } }).select(
    "_id isOnline lastSeen"
  );

  return peers.map((peer) => {
    const peerId = String(peer._id);
    return {
      userId: peerId,
      isOnline: isUserOnline(peerId) || Boolean(peer.isOnline),
      lastSeen: peer.lastSeen || null
    };
  });
};

const clearUserTypingInConversation = (io, conversationId, userId, userName) => {
  const convMap = activeTypingTimers.get(conversationId);
  if (!convMap) return;

  const timer = convMap.get(userId);
  if (!timer) return;

  clearTimeout(timer);
  convMap.delete(userId);
  if (convMap.size === 0) {
    activeTypingTimers.delete(conversationId);
  }

  io.to(`conversation:${conversationId}`).emit("typing:update", {
    conversationId,
    userId,
    userName,
    isTyping: false
  });
};

const clearAllUserTyping = (io, userId, userName) => {
  for (const [conversationId, convMap] of activeTypingTimers.entries()) {
    if (convMap.has(userId)) {
      clearUserTypingInConversation(io, conversationId, userId, userName);
    }
  }
};

const registerSocketHandlers = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        return next(new Error("Authentication error: Missing token"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);

      if (!user) {
        return next(new Error("Authentication error: User not found"));
      }

      socket.user = formatSafeUser(user);
      socket.userId = String(user._id);
      return next();
    } catch {
      return next(new Error("Authentication error: Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.userId;
    const userName = socket.user.name;

    socket.join(`user:${userId}`);
    const { isFirstConnection } = addUserSocket(userId, socket.id);

    console.log(`Authenticated socket connected: ${socket.id} (user: ${userId})`);

    // Register all event handlers synchronously before async presence/delivery sync
    socket.on("presence:sync", async (_payload, callback) => {
      try {
        const snapshot = await buildPresenceSnapshotForUser(userId);
        socket.emit("presence:sync", { users: snapshot });
        if (typeof callback === "function") {
          callback({ ok: true, users: snapshot });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({ ok: false, message: error.message || "Presence sync failed" });
        }
      }
    });

    socket.on("conversation:join", async (payload, callback) => {
      try {
        const conversationId =
          typeof payload === "string" ? payload : payload?.conversationId;

        if (!isValidObjectId(conversationId)) {
          throw new Error("Invalid conversation ID");
        }

        await verifyConversationMembership(conversationId, userId);

        const room = `conversation:${String(conversationId)}`;
        await socket.join(room);

        if (typeof callback === "function") {
          callback({ ok: true, conversationId: String(conversationId) });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to join conversation"
          });
        }
      }
    });

    socket.on("conversation:leave", async (payload, callback) => {
      try {
        const conversationId =
          typeof payload === "string" ? payload : payload?.conversationId;

        if (conversationId && typeof conversationId === "string") {
          clearUserTypingInConversation(io, conversationId, userId, userName);
          await socket.leave(`conversation:${conversationId}`);
        }

        if (typeof callback === "function") {
          callback({ ok: true });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to leave conversation"
          });
        }
      }
    });

    socket.on("typing:start", async (payload, callback) => {
      try {
        const conversationId =
          typeof payload === "string" ? payload : payload?.conversationId;

        if (!isValidObjectId(conversationId)) {
          throw new Error("Invalid conversation ID");
        }

        await verifyConversationMembership(conversationId, userId);
        const convKey = String(conversationId);

        let convMap = activeTypingTimers.get(convKey);
        if (!convMap) {
          convMap = new Map();
          activeTypingTimers.set(convKey, convMap);
        }

        const existingTimer = convMap.get(userId);
        const wasAlreadyTyping = Boolean(existingTimer);
        if (existingTimer) {
          clearTimeout(existingTimer);
        }

        const timer = setTimeout(() => {
          clearUserTypingInConversation(io, convKey, userId, userName);
        }, TYPING_TIMEOUT_MS);

        convMap.set(userId, timer);

        if (!wasAlreadyTyping) {
          socket.to(`conversation:${convKey}`).emit("typing:update", {
            conversationId: convKey,
            userId,
            userName,
            isTyping: true
          });
        }

        if (typeof callback === "function") {
          callback({ ok: true });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to start typing indicator"
          });
        }
      }
    });

    socket.on("typing:stop", async (payload, callback) => {
      try {
        const conversationId =
          typeof payload === "string" ? payload : payload?.conversationId;

        if (!isValidObjectId(conversationId)) {
          throw new Error("Invalid conversation ID");
        }

        await verifyConversationMembership(conversationId, userId);
        clearUserTypingInConversation(io, String(conversationId), userId, userName);

        if (typeof callback === "function") {
          callback({ ok: true });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to stop typing indicator"
          });
        }
      }
    });

    socket.on("message:send", async (payload, callback) => {
      try {
        if (!payload || typeof payload !== "object") {
          throw new Error("Invalid message payload");
        }

        const { conversationId, content, clientTempId } = payload;

        // Always derive senderId from authenticated socket identity, never from payload
        const { message: createdMessage, participantIds } = await createMessage({
          conversationId,
          senderId: userId,
          content
        });

        // Clear sender's typing indicator immediately on send
        clearUserTypingInConversation(io, createdMessage.conversationId, userId, userName);

        let finalMessage = createdMessage;

        // If any recipient has an active socket connection, mark delivered immediately
        const recipientIds = participantIds.filter((id) => id !== userId);
        const hasOnlineRecipient = recipientIds.some((id) => isUserOnline(id));

        if (hasOnlineRecipient && recipientIds.length > 0) {
          const delivered = await markMessageDelivered({
            messageId: createdMessage.id,
            userId: recipientIds[0]
          });
          if (delivered) {
            finalMessage = {
              ...createdMessage,
              status: delivered.status,
              deliveredAt: delivered.deliveredAt
            };
          }
        }

        // Message is persisted in MongoDB before broadcasting
        io.to(`conversation:${finalMessage.conversationId}`).emit("message:new", {
          message: finalMessage,
          clientTempId: typeof clientTempId === "string" ? clientTempId : undefined
        });

        const lastMessagePayload = {
          id: finalMessage.id,
          content: finalMessage.content,
          senderId: finalMessage.sender.id,
          createdAt: finalMessage.createdAt
        };

        for (const participantId of participantIds) {
          io.to(`user:${participantId}`).emit("conversation:updated", {
            conversationId: finalMessage.conversationId,
            lastMessage: lastMessagePayload,
            lastMessageAt: finalMessage.createdAt
          });
        }

        if (typeof callback === "function") {
          callback({
            ok: true,
            message: finalMessage,
            clientTempId: typeof clientTempId === "string" ? clientTempId : undefined
          });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Failed to send message"
          });
        }
      }
    });

    socket.on("message:delivered", async (payload, callback) => {
      try {
        const messageId =
          typeof payload === "string" ? payload : payload?.messageId;

        if (!isValidObjectId(messageId)) {
          throw new Error("Invalid message ID");
        }

        const result = await markMessageDelivered({ messageId, userId });
        if (result) {
          const statusPayload = {
            conversationId: result.conversationId,
            messageIds: [result.messageId],
            status: "delivered",
            deliveredAt: result.deliveredAt
          };

          io.to(`conversation:${result.conversationId}`).emit(
            "message:status",
            statusPayload
          );
          io.to(`user:${result.senderId}`).emit("message:status", statusPayload);
        }

        if (typeof callback === "function") {
          callback({ ok: true, updated: Boolean(result) });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to mark message delivered"
          });
        }
      }
    });

    socket.on("message:read", async (payload, callback) => {
      try {
        const conversationId =
          typeof payload === "string" ? payload : payload?.conversationId;

        const result = await markConversationMessagesAsRead({
          conversationId,
          userId
        });

        if (result.updatedCount > 0) {
          const readPayload = {
            conversationId: result.conversationId,
            messageIds: result.messageIds,
            status: "read",
            readAt: result.readAt,
            readerId: result.readerId
          };

          io.to(`conversation:${result.conversationId}`).emit(
            "message:read",
            readPayload
          );

          for (const participantId of result.participantIds) {
            io.to(`user:${participantId}`).emit("message:read", readPayload);
          }
        }

        if (typeof callback === "function") {
          callback({
            ok: true,
            updatedCount: result.updatedCount,
            messageIds: result.messageIds,
            readAt: result.readAt
          });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({
            ok: false,
            message: error.message || "Unable to mark messages read"
          });
        }
      }
    });

    socket.on("disconnect", async (reason) => {
      console.log(`Socket disconnected: ${socket.id} (${reason})`);

      clearAllUserTyping(io, userId, userName);

      const { isLastConnection } = removeUserSocket(userId, socket.id);
      if (!isLastConnection) {
        return;
      }

      try {
        const lastSeen = new Date();
        await User.updateOne(
          { _id: userId },
          { $set: { isOnline: false, lastSeen } }
        );

        const peerIds = await getPeerUserIds(userId);
        const presencePayload = {
          userId,
          isOnline: false,
          lastSeen
        };

        for (const peerId of peerIds) {
          io.to(`user:${peerId}`).emit("presence:update", presencePayload);
        }
      } catch (err) {
        console.error("Socket disconnect presence update error:", err.message);
      }
    });

    // Run initial presence & pending delivery sync asynchronously
    (async () => {
      try {
        if (isFirstConnection) {
          await User.updateOne(
            { _id: userId, isOnline: false },
            { $set: { isOnline: true } }
          );

          const peerIds = await getPeerUserIds(userId);
          const presencePayload = {
            userId,
            isOnline: true,
            lastSeen: socket.user.lastSeen || null
          };

          for (const peerId of peerIds) {
            io.to(`user:${peerId}`).emit("presence:update", presencePayload);
          }
        }

        const snapshot = await buildPresenceSnapshotForUser(userId);
        socket.emit("presence:sync", { users: snapshot });

        const deliveredBatches = await markUndeliveredMessagesForUser(userId);
        for (const batch of deliveredBatches) {
          io.to(`conversation:${batch.conversationId}`).emit("message:status", {
            conversationId: batch.conversationId,
            messageIds: batch.messageIds,
            status: "delivered",
            deliveredAt: batch.deliveredAt
          });
          for (const senderId of batch.senderIds) {
            io.to(`user:${senderId}`).emit("message:status", {
              conversationId: batch.conversationId,
              messageIds: batch.messageIds,
              status: "delivered",
              deliveredAt: batch.deliveredAt
            });
          }
        }
      } catch (err) {
        console.error("Socket connect presence/delivery sync error:", err.message);
      }
    })();
  });
};

module.exports = { registerSocketHandlers };
