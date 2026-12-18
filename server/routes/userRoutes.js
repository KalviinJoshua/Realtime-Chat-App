const express = require("express");
const { updateProfile, searchUsers } = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.patch("/profile", updateProfile);
router.get("/search", searchUsers);

module.exports = router;
