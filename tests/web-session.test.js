import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEB_SESSION_KEY,
  WEB_SPLASH_COOLDOWN_MS,
  readWebSession,
  writeWebSession,
  shouldPlayWebLaunchSplash,
  resolveRestoredWebSession,
} from '../ui/web-session.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('writeWebSession y readWebSession guardan y validan el estado de navegación móvil', () => {
  const storage = memoryStorage();
  const now = 1_700_000_000_000;
  assert.equal(writeWebSession({
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: 'note-42',
    viewMode: 'day',
    viewDate: '2026-12-30',
    savedToday: '2026-12-30',
    scrollTop: 284.7,
  }, storage, now), true);

  assert.deepEqual(readWebSession(storage), {
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: 'note-42',
    viewMode: 'day',
    viewDate: '2026-12-30',
    savedToday: '2026-12-30',
    scrollTop: 285,
    savedAt: now,
  });
});

test('readWebSession devuelve null si no hay datos o el JSON está corrupto', () => {
  assert.equal(readWebSession(memoryStorage()), null);
  assert.equal(readWebSession(memoryStorage({ [WEB_SESSION_KEY]: '{roto' })), null);
});

test('shouldPlayWebLaunchSplash solo reproduce la animación en primer arranque o tras el periodo de reposo', () => {
  const now = 1_700_000_000_000;
  assert.equal(shouldPlayWebLaunchSplash(null, now), true);
  assert.equal(shouldPlayWebLaunchSplash({ savedAt: 0 }, now), true);
  assert.equal(shouldPlayWebLaunchSplash({ savedAt: now - 2000 }, now), false);
  assert.equal(shouldPlayWebLaunchSplash({ savedAt: now - (WEB_SPLASH_COOLDOWN_MS - 1000) }, now), false);
  assert.equal(shouldPlayWebLaunchSplash({ savedAt: now + 60_000 }, now), false);
  assert.equal(shouldPlayWebLaunchSplash({ savedAt: now - WEB_SPLASH_COOLDOWN_MS }, now), true);
});

test('resolveRestoredWebSession restaura la pestaña, la nota abierta y el scroll cuando la nota sigue existiendo', () => {
  const restored = resolveRestoredWebSession({
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: 'n1',
    viewMode: 'day',
    viewDate: '2026-12-30',
    savedToday: '2026-12-30',
    scrollTop: 410,
    savedAt: 1000,
  }, {
    today: '2026-12-30',
    defaultView: 'day',
    noteIds: new Set(['n1', 'n2']),
  });

  assert.deepEqual(restored, {
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: 'n1',
    viewMode: 'day',
    viewDate: '2026-12-30',
    scrollTop: 410,
  });
});

test('resolveRestoredWebSession limpia activeNoteId si la nota fue eliminada y avanza al día actual si seguía hoy', () => {
  const restored = resolveRestoredWebSession({
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: 'borrada',
    viewMode: 'week',
    viewDate: '2026-12-29',
    savedToday: '2026-12-29',
    scrollTop: 320,
    savedAt: 1000,
  }, {
    today: '2026-12-30',
    defaultView: 'day',
    noteIds: new Set(['otra']),
  });

  assert.deepEqual(restored, {
    activeTab: 'notes',
    organizeTab: 'notes',
    activeNoteId: null,
    viewMode: 'week',
    viewDate: '2026-12-30',
    scrollTop: null,
  });
});

test('resolveRestoredWebSession conserva una fecha futura o pasada elegida manualmente aunque cambie el día', () => {
  const restored = resolveRestoredWebSession({
    activeTab: 'schedule',
    organizeTab: 'tasks',
    activeNoteId: null,
    viewMode: 'day',
    viewDate: '2027-01-10',
    savedToday: '2026-12-29',
    scrollTop: 180,
    savedAt: 1000,
  }, {
    today: '2026-12-30',
    defaultView: 'day',
    noteIds: new Set(),
  });

  assert.equal(restored.viewDate, '2027-01-10');
  assert.equal(restored.scrollTop, 180);
});
