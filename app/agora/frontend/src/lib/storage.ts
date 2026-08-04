const KEYS = {
  OTP_URL:                     "otpauth_url",
  NOTIFICATIONS:               "agora.notificaciones",
  NOTIFICATIONS_READ_CUTOFF:   "agora.notificaciones.lastReadAt",
  META_INBOX_UNREAD_BY_USER:   "agora.metaInbox.unreadByUser",
  META_INBOX_DEBUG_REALTIME:   "agora.metaInbox.debugRealtime",
} as const;

export const storage = {
  getOtpUrl: () => localStorage.getItem(KEYS.OTP_URL),
  setOtpUrl: (url: string) => localStorage.setItem(KEYS.OTP_URL, url),
  removeOtpUrl: () => localStorage.removeItem(KEYS.OTP_URL),

  getNotifications: () => localStorage.getItem(KEYS.NOTIFICATIONS),
  setNotifications: (value: string) => localStorage.setItem(KEYS.NOTIFICATIONS, value),

  getNotificationsReadCutoff: () => localStorage.getItem(KEYS.NOTIFICATIONS_READ_CUTOFF),
  setNotificationsReadCutoff: (value: string) => localStorage.setItem(KEYS.NOTIFICATIONS_READ_CUTOFF, value),

  getMetaInboxUnreadByUser: () => localStorage.getItem(KEYS.META_INBOX_UNREAD_BY_USER),
  setMetaInboxUnreadByUser: (value: string) => localStorage.setItem(KEYS.META_INBOX_UNREAD_BY_USER, value),

  isMetaInboxRealtimeDebugEnabled: () =>
    localStorage.getItem(KEYS.META_INBOX_DEBUG_REALTIME) === "1",
  setMetaInboxRealtimeDebugEnabled: (enabled: boolean) =>
    enabled
      ? localStorage.setItem(KEYS.META_INBOX_DEBUG_REALTIME, "1")
      : localStorage.removeItem(KEYS.META_INBOX_DEBUG_REALTIME),
} as const;
