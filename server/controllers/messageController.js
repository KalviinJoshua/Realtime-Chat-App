const {
  createMessage,
  getMessagesForConversation,
  markMessageDelivered,
  markConversationMessagesAsRead
} = require("../services/messageService");
const { isUserOnline } = require("../socket/presenceStore");

/**
 * POST /api/messages
 */
const sendMessage = async (req, res, next) => {
  try {
    const { conversationId, content } = req.body || {};

    const { message: createdMessage, participantIds } = await createMessage({
      conversationId,
      senderId: req.user._id,
      content
    });

    let message = createdMessage;
    const senderStr = String(req.user._id);
    const recipientIds = participantIds.filter((id) => id !== senderStr);
    if (recipientIds.some((id) => isUserOnline(id)) && recipientIds.length > 0) {
      const delivered = await markMessageDelivered({
        messageId: createdMessage.id,
        userId: recipientIds[0]
      });
      if (delivered) {
        message = {
          ...createdMessage,
          status: delivered.status,
          deliveredAt: delivered.deliveredAt
        };
      }
    }

    const io = req.app.get("io");
    if (io) {
      io.to(`conversation:${message.conversationId}`).emit("message:new", {
        message
      });

      const lastMessagePayload = {
        id: message.id,
        content: message.content,
        senderId: message.sender.id,
        createdAt: message.createdAt
      };

      for (const participantId of participantIds) {
        io.to(`user:${participantId}`).emit("conversation:updated", {
          conversationId: message.conversationId,
          lastMessage: lastMessagePayload,
          lastMessageAt: message.createdAt
        });
      }
    }

    return res.status(201).json({
      success: true,
      message
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/messages/:conversationId?page=1&limit=30
 */
const getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { page, limit } = req.query;

    const result = await getMessagesForConversation({
      conversationId,
      userId: req.user._id,
      page,
      limit
    });

    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/messages/:conversationId/read
 */
const markMessagesRead = async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    const result = await markConversationMessagesAsRead({
      conversationId,
      userId: req.user._id
    });

    const io = req.app.get("io");
    if (io && result.updatedCount > 0) {
      const readPayload = {
        conversationId: result.conversationId,
        messageIds: result.messageIds,
        status: "read",
        readAt: result.readAt,
        readerId: result.readerId
      };

      io.to(`conversation:${result.conversationId}`).emit("message:read", readPayload);
      for (const participantId of result.participantIds) {
        io.to(`user:${participantId}`).emit("message:read", readPayload);
      }
    }

    return res.status(200).json({
      success: true,
      conversationId: result.conversationId,
      updatedCount: result.updatedCount,
      messageIds: result.messageIds,
      readAt: result.readAt
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendMessage,
  getMessages,
  markMessagesRead
};
