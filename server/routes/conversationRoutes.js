const express = require("express");
const {
  createOrGetConversation,
  getConversations,
  getConversationById
} = require("../controllers/conversationController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.post("/", createOrGetConversation);
router.get("/", getConversations);
router.get("/:id", getConversationById);

module.exports = router;
