// Telegram WebApp SDK wrapper with safe fallback outside Telegram

const tg = () => window.Telegram?.WebApp || null;

export const isTelegramEnv = () => {
  const app = tg();
  return Boolean(app && app.initData && app.initData.length > 0);
};

export function initTelegramApp(theme = 'dark') {
  const app = tg();
  if (!app) return;
  try {
    app.ready();
    app.expand();
    if (typeof app.disableVerticalSwipes === 'function') {
      app.disableVerticalSwipes();
    }
    applyTelegramChrome(theme);
  } catch (err) {
    console.warn('[KHL IQ] Telegram init skipped:', err);
  }
}

export function applyTelegramChrome(theme = 'dark') {
  const app = tg();
  const bg = theme === 'light' ? '#F4F6FB' : '#0B0D14';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);

  if (!app) return;
  try {
    if (typeof app.setHeaderColor === 'function') app.setHeaderColor(bg);
    if (typeof app.setBackgroundColor === 'function') app.setBackgroundColor(bg);
    if (typeof app.setBottomBarColor === 'function') app.setBottomBarColor(bg);
  } catch {
    // Older SDK versions may not support color setters
  }
}

export function getTelegramUser() {
  const user = tg()?.initDataUnsafe?.user;
  if (user) {
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Пользователь';
    const initials = [user.first_name?.[0], user.last_name?.[0]].filter(Boolean).join('').toUpperCase() || 'KQ';
    return {
      id: user.id,
      name: fullName,
      username: user.username ? `@${user.username}` : `id${user.id}`,
      photoUrl: user.photo_url || '',
      initials,
      isPremium: Boolean(user.is_premium),
      isTelegram: true
    };
  }
  return {
    id: 0,
    name: 'Алексей Морозов',
    username: '@khl_iq_demo',
    photoUrl: '',
    initials: 'АМ',
    isPremium: true,
    isTelegram: false
  };
}

export function triggerHaptic(type = 'light', enabled = true) {
  if (!enabled) return;
  const hf = tg()?.HapticFeedback;
  if (!hf) return;
  try {
    if (type === 'success' || type === 'warning' || type === 'error') {
      hf.notificationOccurred(type);
    } else if (type === 'selection') {
      hf.selectionChanged();
    } else {
      hf.impactOccurred(type);
    }
  } catch {
    // Ignore unsupported haptic calls
  }
}

let currentBackHandler = null;

export function setTelegramBackButton(visible, onClick) {
  const bb = tg()?.BackButton;
  if (!bb) return;
  try {
    if (currentBackHandler) {
      bb.offClick(currentBackHandler);
      currentBackHandler = null;
    }
    if (visible && typeof onClick === 'function') {
      currentBackHandler = onClick;
      bb.onClick(onClick);
      bb.show();
    } else {
      bb.hide();
    }
  } catch {
    // Ignore older SDK
  }
}

export function shareLink(text, url = window.location.href) {
  const app = tg();
  if (app && typeof app.openTelegramLink === 'function' && isTelegramEnv()) {
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    app.openTelegramLink(shareUrl);
    return true;
  }
  return false;
}
