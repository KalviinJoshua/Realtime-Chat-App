const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true
        }
      ],
      required: true,
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length === 2 &&
          String(arr[0]) !== String(arr[1]),
        message: "A direct conversation must have exactly two distinct participants"
      }
    },
    participantPairKey: {
      type: String,
      required: true,
      unique: true
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null
    },
    lastMessageAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1, updatedAt: -1 });

conversationSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.__v;
    delete ret.participantPairKey;
    return ret;
  }
});

module.exports = mongoose.model("Conversation", conversationSchema);
