const User = require("../models/User");
const { formatSafeUser } = require("../utils/formatUser");

const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * PATCH /api/users/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const { name, bio, avatarUrl } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
        return res.status(400).json({
          success: false,
          message: "Name must be between 2 and 60 characters"
        });
      }
      updates.name = name.trim();
    }

    if (bio !== undefined) {
      if (typeof bio !== "string" || bio.trim().length > 160) {
        return res.status(400).json({
          success: false,
          message: "Bio must be a string of at most 160 characters"
        });
      }
      updates.bio = bio.trim();
    }

    if (avatarUrl !== undefined) {
      if (typeof avatarUrl !== "string") {
        return res.status(400).json({
          success: false,
          message: "Avatar URL must be a string"
        });
      }
      const trimmedUrl = avatarUrl.trim();
      if (trimmedUrl && !URL_REGEX.test(trimmedUrl)) {
        return res.status(400).json({
          success: false,
          message: "Avatar URL must be a valid http or https image URL"
        });
      }
      updates.avatarUrl = trimmedUrl;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one profile field to update (name, bio, or avatarUrl)"
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: formatSafeUser(updatedUser)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/users/search?q=keyword&page=1&limit=20
 */
const searchUsers = async (req, res, next) => {
  try {
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = {
      _id: { $ne: req.user._id }
    };

    if (rawQuery) {
      const pattern = new RegExp(escapeRegex(rawQuery), "i");
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email avatarUrl bio isOnline lastSeen createdAt updatedAt")
        .sort({ isOnline: -1, name: 1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      users: users.map(formatSafeUser),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  updateProfile,
  searchUsers
};
