const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const { formatSafeUser } = require("../utils/formatUser");
const { getUnreadCountsForUser } = require("../services/messageService");

const SAFE_PARTICIPANT_FIELDS = "name email avatarUrl bio isOnline lastSeen createdAt updatedAt";
const SAFE_LAST_MESSAGE_FIELDS = "content sender createdAt updatedAt";

const buildPairKey = (idA, idB) => [String(idA), String(idB)].sort().join("_");

const formatLastMessage = (lastMessage) => {
  if (!lastMessage || typeof lastMessage !== "object" || lastMessage.content === undefined) {
    return null;
  }

  return {
    id: String(lastMessage._id),
    content: lastMessage.content,
    senderId: String(lastMessage.sender),
    createdAt: lastMessage.createdAt
  };
};

const formatConversation = (conversation, currentUserId, unreadCount = 0) => {
  const currentIdStr = String(currentUserId);
  const participants = (conversation.participants || []).map(formatSafeUser);
  const otherParticipant =
    participants.find((participant) => participant.id !== currentIdStr) || null;

  return {
    id: String(conversation._id),
    participants,
    otherParticipant,
    lastMessage: formatLastMessage(conversation.lastMessage),
    lastMessageAt: conversation.lastMessageAt || null,
    unreadCount,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt
  };
};

/**
 * POST /api/conversations
 */
const createOrGetConversation = async (req, res, next) => {
  try {
    const targetUserId = req.body?.participantId || req.body?.userId;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: "A valid target user ID is required"
      });
    }

    const currentUserId = String(req.user._id);
    if (String(targetUserId) === currentUserId) {
      return res.status(400).json({
        success: false,
        message: "You cannot start a conversation with yourself"
      });
    }

    const targetUser = await User.findById(targetUserId).select("_id");
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "Target user not found"
      });
    }

    const participantPairKey = buildPairKey(currentUserId, targetUserId);

    let conversation = await Conversation.findOne({ participantPairKey })
      .populate("participants", SAFE_PARTICIPANT_FIELDS)
      .populate("lastMessage", SAFE_LAST_MESSAGE_FIELDS);

    if (conversation) {
      const countsMap = await getUnreadCountsForUser([conversation._id], req.user._id);
      return res.status(200).json({
        success: true,
        created: false,
        conversation: formatConversation(
          conversation,
          currentUserId,
          countsMap.get(String(conversation._id)) || 0
        )
      });
    }

    try {
      const created = await Conversation.create({
        participants: [currentUserId, String(targetUserId)],
        participantPairKey
      });

      conversation = await Conversation.findById(created._id)
        .populate("participants", SAFE_PARTICIPANT_FIELDS)
        .populate("lastMessage", SAFE_LAST_MESSAGE_FIELDS);

      return res.status(201).json({
        success: true,
        created: true,
        conversation: formatConversation(conversation, currentUserId)
      });
    } catch (createError) {
      // Handle concurrent creation race via unique participantPairKey index
      if (createError.code === 11000) {
        const existing = await Conversation.findOne({ participantPairKey })
          .populate("participants", SAFE_PARTICIPANT_FIELDS)
          .populate("lastMessage", SAFE_LAST_MESSAGE_FIELDS);

        if (existing) {
          return res.status(200).json({
            success: true,
            created: false,
            conversation: formatConversation(existing, currentUserId)
          });
        }
      }
      throw createError;
    }
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/conversations
 */
const getConversations = async (req, res, next) => {
  try {
    const currentUserId = String(req.user._id);

    const conversations = await Conversation.find({
      participants: req.user._id
    })
      .populate("participants", SAFE_PARTICIPANT_FIELDS)
      .populate("lastMessage", SAFE_LAST_MESSAGE_FIELDS);

    conversations.sort((a, b) => {
      const timeA = new Date(a.lastMessageAt || a.updatedAt).getTime();
      const timeB = new Date(b.lastMessageAt || b.updatedAt).getTime();
      return timeB - timeA;
    });

    const countsMap = await getUnreadCountsForUser(
      conversations.map((c) => c._id),
      req.user._id
    );

    let totalUnreadCount = 0;
    const formatted = conversations.map((conv) => {
      const unreadCount = countsMap.get(String(conv._id)) || 0;
      totalUnreadCount += unreadCount;
      return formatConversation(conv, currentUserId, unreadCount);
    });

    return res.status(200).json({
      success: true,
      totalUnreadCount,
      conversations: formatted
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/conversations/:id
 */
const getConversationById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID"
      });
    }

    const conversation = await Conversation.findById(id)
      .populate("participants", SAFE_PARTICIPANT_FIELDS)
      .populate("lastMessage", SAFE_LAST_MESSAGE_FIELDS);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found"
      });
    }

    const currentUserId = String(req.user._id);
    const isParticipant = conversation.participants.some(
      (participant) => String(participant._id) === currentUserId
    );

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to access this conversation"
      });
    }

    const countsMap = await getUnreadCountsForUser([conversation._id], req.user._id);

    return res.status(200).json({
      success: true,
      conversation: formatConversation(
        conversation,
        currentUserId,
        countsMap.get(String(conversation._id)) || 0
      )
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createOrGetConversation,
  getConversations,
  getConversationById
};
