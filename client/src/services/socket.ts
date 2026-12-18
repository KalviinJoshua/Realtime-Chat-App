import { io, type Socket } from 'socket.io-client';
import { getApiBaseUrl } from './api';

let socketInstance: Socket | null = null;
let currentToken: string | null = null;

/**
 * Returns a shared Socket.io client instance configured for the NexusChat backend.
 */
export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(getApiBaseUrl(), {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }

  return socketInstance;
}

/**
 * Authenticates and connects the shared Socket.io client using the active JWT.
 */
export function connectSocket(token: string): Socket {
  const socket = getSocket();
  const tokenChanged = currentToken !== token;
  currentToken = token;
  socket.auth = { token };

  if (tokenChanged && socket.connected) {
    socket.disconnect();
  }

  if (!socket.connected) {
    socket.connect();
  }

  return socket;
}

/**
 * Disconnects the shared Socket.io client and clears auth state.
 */
export function disconnectSocket(): void {
  currentToken = null;
  if (socketInstance) {
    socketInstance.auth = {};
    if (socketInstance.connected) {
      socketInstance.disconnect();
    }
  }
}
