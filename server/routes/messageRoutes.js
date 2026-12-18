const express = require("express");
const {
  sendMessage,
  getMessages,
  markMessagesRead
} = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.post("/", sendMessage);
router.get("/:conversationId", getMessages);
router.patch("/:conversationId/read", markMessagesRead);

module.exports = router;
