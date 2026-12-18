const userSockets = new Map();

const addUserSocket = (userId, socketId) => {
  const key = String(userId);
  let sockets = userSockets.get(key);
  const wasOnline = Boolean(sockets && sockets.size > 0);

  if (!sockets) {
    sockets = new Set();
    userSockets.set(key, sockets);
  }

  sockets.add(socketId);

  return {
    isFirstConnection: !wasOnline,
    connectionCount: sockets.size
  };
};

const removeUserSocket = (userId, socketId) => {
  const key = String(userId);
  const sockets = userSockets.get(key);

  if (!sockets) {
    return {
      isLastConnection: false,
      connectionCount: 0
    };
  }

  sockets.delete(socketId);

  if (sockets.size === 0) {
    userSockets.delete(key);
    return {
      isLastConnection: true,
      connectionCount: 0
    };
  }

  return {
    isLastConnection: false,
    connectionCount: sockets.size
  };
};

const isUserOnline = (userId) => {
  const sockets = userSockets.get(String(userId));
  return Boolean(sockets && sockets.size > 0);
};

module.exports = {
  addUserSocket,
  removeUserSocket,
  isUserOnline
};
