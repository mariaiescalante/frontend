import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { http } from '../services/api';
import useAuth from '../hooks/useAuth';

const DEFAULT_NOTIFICATION_CONTEXT = {
  notifications: [],
  unreadCount: 0,
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  removeNotification: async () => {},
  clearNotifications: async () => {},
  fetchNotifications: async () => {},
};

const NotificationContext = createContext(DEFAULT_NOTIFICATION_CONTEXT);

export const useNotifications = () => {
  return useContext(NotificationContext) || DEFAULT_NOTIFICATION_CONTEXT;
};

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await http.get('/notifications');
      const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
      setNotifications(list);
      const unread = list.filter((n) => !n.is_read).length;
      setUnreadCount(unread);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  }, [user]);

  // Socket connection reference
  const socketRef = useRef(null);

  // Initial fetch on login & WebSocket connection
  useEffect(() => {
    if (user) {
      // 1. Cargar notificaciones existentes
      fetchNotifications();

      // 2. Conectar WebSocket
      const url = import.meta.env.VITE_API_URL || 'https://backend-sgums.onrender.com/api';
      const baseUrl = url.replace('/api', ''); // remove /api if present

      const newSocket = io(baseUrl, {
        query: { userId: user.id || user.id_user }
      });
      socketRef.current = newSocket;

      // Escuchar nuevas notificaciones en vivo
      newSocket.on('new_notification', (notification) => {
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
        
        // Aquí podríamos disparar un Toast si quisiéramos:
        // toast.info(notification.title);
      });

      return () => {
        newSocket.disconnect();
        socketRef.current = null;
      };
    } else {
      // Limpiar cuando el usuario cierra sesión
      setNotifications([]);
      setUnreadCount(0);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    }
  }, [user, fetchNotifications]);

  const markAsRead = async (id) => {
    try {
      await http.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id_notification === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await http.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const removeNotification = async (id) => {
    try {
      await http.delete(`/notifications/${id}`);
      setNotifications((prev) => {
        const next = prev.filter((n) => n.id_notification !== id);
        setUnreadCount(next.filter((n) => !n.is_read).length);
        return next;
      });
    } catch (error) {
      console.error('Error removing notification:', error);
    }
  };

  const clearNotifications = async ({ onlyRead = false } = {}) => {
    try {
      const endpoint = onlyRead ? '/notifications?only_read=true' : '/notifications';
      await http.delete(endpoint);
      if (onlyRead) {
        setNotifications((prev) => {
          const next = prev.filter((n) => !n.is_read);
          setUnreadCount(next.length);
          return next;
        });
      } else {
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('Error clearing notifications:', error);
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        removeNotification,
        clearNotifications,
        fetchNotifications
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
