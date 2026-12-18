const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { formatSafeUser } = require("../utils/formatUser");

const SAFE_USER_FIELDS = "name email avatarUrl bio isOnline lastSeen createdAt updatedAt";
const MAX_MESSAGE_LENGTH = 5000;

const createHttpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const formatSafeMessage = (message) => ({
  id: String(message._id),
  conversationId: String(message.conversation),
  sender:
    message.sender && typeof message.sender === "object" && message.sender.email
      ? formatSafeUser(message.sender)
      : { id: String(message.sender) },
  content: message.content,
  status: message.status || "sent",
  deliveredAt: message.deliveredAt || null,
  readAt: message.readAt || null,
  createdAt: message.createdAt,
  updatedAt: message.updatedAt
});

const verifyConversationMembership = async (conversationId, userId) => {
  if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
    throw createHttpError(400, "Invalid conversation ID");
  }

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw createHttpError(404, "Conversation not found");
  }

  const userIdStr = String(userId);
  const isParticipant = conversation.participants.some(
    (participantId) => String(participantId) === userIdStr
  );

  if (!isParticipant) {
    throw createHttpError(403, "Not authorized to access this conversation");
  }

  return conversation;
};

const createMessage = async ({ conversationId, senderId, content }) => {
  if (typeof content !== "string") {
    throw createHttpError(400, "Message content must be a string");
  }

  const trimmedContent = content.trim();
  if (!trimmedContent) {
    throw createHttpError(400, "Message content cannot be empty");
  }

  if (trimmedContent.length > MAX_MESSAGE_LENGTH) {
    throw createHttpError(
      400,
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`
    );
  }

  const conversation = await verifyConversationMembership(conversationId, senderId);

  const message = await Message.create({
    conversation: conversation._id,
    sender: senderId,
    content: trimmedContent
  });

  await Conversation.findByIdAndUpdate(conversation._id, {
    $set: {
      lastMessage: message._id,
      lastMessageAt: message.createdAt
    }
  });

  await message.populate("sender", SAFE_USER_FIELDS);

  return {
    message: formatSafeMessage(message),
    participantIds: conversation.participants.map((id) => String(id))
  };
};

const getMessagesForConversation = async ({
  conversationId,
  userId,
  page = 1,
  limit = 30
}) => {
  await verifyConversationMembership(conversationId, userId);

  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 30));
  const skip = (safePage - 1) * safeLimit;

  const [rows, total] = await Promise.all([
    Message.find({ conversation: conversationId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("sender", SAFE_USER_FIELDS),
    Message.countDocuments({ conversation: conversationId })
  ]);

  // Reverse so messages in this page are ordered chronologically (oldest -> newest)
  const messages = rows.reverse().map(formatSafeMessage);

  return {
    messages,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
      hasMore: skip + rows.length < total
    }
  };
};

const markMessageDelivered = async ({ messageId, userId }) => {
  if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
    throw createHttpError(400, "Invalid message ID");
  }

  const existing = await Message.findById(messageId).select("conversation sender status");
  if (!existing) {
    throw createHttpError(404, "Message not found");
  }

  const conversation = await verifyConversationMembership(existing.conversation, userId);

  if (String(existing.sender) === String(userId)) {
    throw createHttpError(403, "Sender cannot mark own message as delivered");
  }

  const now = new Date();
  const updated = await Message.findOneAndUpdate(
    {
      _id: existing._id,
      sender: { $ne: userId },
      status: "sent"
    },
    {
      $set: {
        status: "delivered",
        deliveredAt: now
      }
    },
    { new: true }
  );

  if (!updated) {
    return null;
  }

  return {
    messageId: String(updated._id),
    conversationId: String(updated.conversation),
    senderId: String(updated.sender),
    status: updated.status,
    deliveredAt: updated.deliveredAt,
    participantIds: conversation.participants.map((id) => String(id))
  };
};

const markUndeliveredMessagesForUser = async (userId) => {
  const conversations = await Conversation.find({
    participants: userId
  }).select("_id");

  if (conversations.length === 0) {
    return [];
  }

  const conversationIds = conversations.map((c) => c._id);
  const pendingMessages = await Message.find({
    conversation: { $in: conversationIds },
    sender: { $ne: userId },
    status: "sent"
  }).select("_id conversation sender");

  if (pendingMessages.length === 0) {
    return [];
  }

  const now = new Date();
  const messageIds = pendingMessages.map((m) => m._id);

  await Message.updateMany(
    {
      _id: { $in: messageIds },
      status: "sent"
    },
    {
      $set: {
        status: "delivered",
        deliveredAt: now
      }
    }
  );

  const grouped = new Map();
  for (const msg of pendingMessages) {
    const convId = String(msg.conversation);
    if (!grouped.has(convId)) {
      grouped.set(convId, {
        conversationId: convId,
        messageIds: [],
        senderIds: new Set(),
        deliveredAt: now
      });
    }
    const entry = grouped.get(convId);
    entry.messageIds.push(String(msg._id));
    entry.senderIds.add(String(msg.sender));
  }

  return Array.from(grouped.values()).map((entry) => ({
    conversationId: entry.conversationId,
    messageIds: entry.messageIds,
    senderIds: Array.from(entry.senderIds),
    deliveredAt: entry.deliveredAt
  }));
};

const markConversationMessagesAsRead = async ({ conversationId, userId }) => {
  const conversation = await verifyConversationMembership(conversationId, userId);

  const unreadMessages = await Message.find({
    conversation: conversation._id,
    sender: { $ne: userId },
    status: { $in: ["sent", "delivered"] }
  }).select("_id deliveredAt");

  const participantIds = conversation.participants.map((id) => String(id));

  if (unreadMessages.length === 0) {
    return {
      conversationId: String(conversation._id),
      messageIds: [],
      readAt: null,
      readerId: String(userId),
      participantIds,
      updatedCount: 0
    };
  }

  const now = new Date();
  const allIds = unreadMessages.map((m) => m._id);
  const missingDeliveredIds = unreadMessages
    .filter((m) => !m.deliveredAt)
    .map((m) => m._id);

  if (missingDeliveredIds.length > 0) {
    await Message.updateMany(
      {
        _id: { $in: missingDeliveredIds },
        deliveredAt: null
      },
      {
        $set: { deliveredAt: now }
      }
    );
  }

  await Message.updateMany(
    {
      _id: { $in: allIds },
      status: { $in: ["sent", "delivered"] }
    },
    {
      $set: {
        status: "read",
        readAt: now
      }
    }
  );

  return {
    conversationId: String(conversation._id),
    messageIds: allIds.map((id) => String(id)),
    readAt: now,
    readerId: String(userId),
    participantIds,
    updatedCount: allIds.length
  };
};

const getUnreadCountsForUser = async (conversationIds, userId) => {
  if (!conversationIds || conversationIds.length === 0) {
    return new Map();
  }

  const objectIds = conversationIds.map((id) =>
    typeof id === "string" ? new mongoose.Types.ObjectId(id) : id
  );
  const userObjectId =
    typeof userId === "string" ? new mongoose.Types.ObjectId(userId) : userId;

  const rows = await Message.aggregate([
    {
      $match: {
        conversation: { $in: objectIds },
        sender: { $ne: userObjectId },
        status: { $ne: "read" }
      }
    },
    {
      $group: {
        _id: "$conversation",
        count: { $sum: 1 }
      }
    }
  ]);

  const countsMap = new Map();
  for (const row of rows) {
    countsMap.set(String(row._id), row.count);
  }
  return countsMap;
};

module.exports = {
  formatSafeMessage,
  verifyConversationMembership,
  createMessage,
  getMessagesForConversation,
  markMessageDelivered,
  markUndeliveredMessagesForUser,
  markConversationMessagesAsRead,
  getUnreadCountsForUser
};
