// Persistencia ligera de sesión web/móvil para reanudar sin reiniciar ni repetir la animación.

export const WEB_SESSION_KEY = 'kora.web.session.v1';
export const WEB_SPLASH_COOLDOWN_MS = 4 * 60 * 60 * 1000;

const VALID_TABS = new Set(['schedule', 'tasks', 'notes', 'subjects', 'settings']);
const VALID_ORGANIZE_TABS = new Set(['tasks', 'notes', 'subjects']);
const VALID_MODES = new Set(['day', 'week', 'month']);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function defaultStorage() {
  try { return globalThis.localStorage ?? null; }
  catch { return null; }
}

export function readWebSession(storage = defaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(WEB_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      activeTab: VALID_TABS.has(parsed.activeTab) ? parsed.activeTab : 'schedule',
      organizeTab: VALID_ORGANIZE_TABS.has(parsed.organizeTab) ? parsed.organizeTab : 'tasks',
      activeNoteId: typeof parsed.activeNoteId === 'string' && parsed.activeNoteId ? parsed.activeNoteId : null,
      viewMode: VALID_MODES.has(parsed.viewMode) ? parsed.viewMode : null,
      viewDate: typeof parsed.viewDate === 'string' && YMD_RE.test(parsed.viewDate) ? parsed.viewDate : null,
      savedToday: typeof parsed.savedToday === 'string' && YMD_RE.test(parsed.savedToday) ? parsed.savedToday : null,
      scrollTop: Number.isFinite(parsed.scrollTop) && parsed.scrollTop >= 0 ? Math.round(parsed.scrollTop) : null,
      savedAt: Number.isFinite(parsed.savedAt) && parsed.savedAt > 0 ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function writeWebSession(state, storage = defaultStorage(), now = Date.now()) {
  if (!storage || !state || typeof state !== 'object') return false;
  const payload = {
    activeTab: VALID_TABS.has(state.activeTab) ? state.activeTab : 'schedule',
    organizeTab: VALID_ORGANIZE_TABS.has(state.organizeTab) ? state.organizeTab : 'tasks',
    activeNoteId: typeof state.activeNoteId === 'string' && state.activeNoteId ? state.activeNoteId : null,
    viewMode: VALID_MODES.has(state.viewMode) ? state.viewMode : null,
    viewDate: typeof state.viewDate === 'string' && YMD_RE.test(state.viewDate) ? state.viewDate : null,
    savedToday: typeof state.savedToday === 'string' && YMD_RE.test(state.savedToday) ? state.savedToday : null,
    scrollTop: Number.isFinite(state.scrollTop) && state.scrollTop >= 0 ? Math.round(state.scrollTop) : null,
    savedAt: Number.isFinite(now) && now > 0 ? now : Date.now(),
  };
  try {
    storage.setItem(WEB_SESSION_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function shouldPlayWebLaunchSplash(saved, now = Date.now(), cooldownMs = WEB_SPLASH_COOLDOWN_MS) {
  if (!saved || !saved.savedAt) return true;
  if (now < saved.savedAt) return false;
  return (now - saved.savedAt) >= cooldownMs;
}

export function resolveRestoredWebSession(saved, { today, defaultView = 'week', noteIds = new Set() } = {}) {
  if (!saved) return null;
  const ids = noteIds instanceof Set ? noteIds : new Set(noteIds);
  const activeTab = VALID_TABS.has(saved.activeTab) ? saved.activeTab : 'schedule';
  const organizeTab = VALID_ORGANIZE_TABS.has(saved.organizeTab) ? saved.organizeTab : 'tasks';
  const activeNoteId = saved.activeNoteId && ids.has(saved.activeNoteId) ? saved.activeNoteId : null;
  const viewMode = VALID_MODES.has(saved.viewMode)
    ? saved.viewMode
    : (VALID_MODES.has(defaultView) ? defaultView : 'week');

  let viewDate = today;
  if (saved.viewDate && YMD_RE.test(saved.viewDate)) {
    const wasFollowingToday = Boolean(saved.savedToday && saved.viewDate === saved.savedToday && saved.savedToday !== today);
    viewDate = wasFollowingToday ? today : saved.viewDate;
  }

  const preserveScroll = activeTab !== 'notes' || !saved.activeNoteId || Boolean(activeNoteId);
  return {
    activeTab,
    organizeTab,
    activeNoteId,
    viewMode,
    viewDate,
    scrollTop: preserveScroll ? saved.scrollTop : null,
  };
}
