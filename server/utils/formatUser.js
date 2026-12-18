const formatSafeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  avatarUrl: user.avatarUrl || "",
  bio: user.bio || "",
  isOnline: Boolean(user.isOnline),
  lastSeen: user.lastSeen || null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt
});

module.exports = { formatSafeUser };
