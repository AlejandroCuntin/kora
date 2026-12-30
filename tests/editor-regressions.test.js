import { fileURLToPath } from 'node:url';

async function checkEditors() {
  const { createAddModal } = await import('../ui/add-modal.js');
  const { createBlockView } = await import('../ui/block-view.js');
  const { renderNotesView } = await import('../ui/notes-view.js');
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const same = (actual, expected, message) =>
    check(JSON.stringify(actual) === JSON.stringify(expected), message);
  const run = (name, fn) => {
    document.body.replaceChildren();
    try { fn(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error.stack }); }
  };
  const click = (selector) => document.querySelector(selector).click();

  run('nombre oculto no bloquea la validación nativa al elegir categoría', () => {
    let saved;
    const modal = createAddModal({
      getSubjects: () => [{ id: 's', name: 'Física' }],
      onSave: (payload) => { saved = payload; },
    });
    modal.open({ day: '2026-12-07' });
    click('[data-source="custom"]');
    const input = document.querySelector('#addModalText');
    input.value = '   ';
    check(!input.checkValidity() && input.validity.patternMismatch, 'El nombre libre vacío debe ser inválido');
    click('[data-source="activity"]');
    document.querySelector('#addModalCategory').value = 's';
    const form = document.querySelector('form');
    check(input.disabled && !input.willValidate && form.checkValidity(), 'El nombre oculto sigue validándose');
    form.requestSubmit();
    same([saved?.text, saved?.subject], ['Física', 's'], 'No se guardó la categoría');
    modal.open();
    click('[data-source="custom"]');
    check(!input.disabled && input.required, 'El nombre libre debe volver a validarse');
  });

  for (const [repeat, label] of [
    [{ unit: 'day', every: 2 }, 'Cada 2 días'],
    [{ unit: 'week', every: 2 }, 'Cada 2 semanas'],
  ]) {
    run(`describe y conserva ${label.toLowerCase()} hasta editar sus días`, () => {
      let saved;
      const modal = createAddModal({ getSubjects: () => [], onSave: (payload) => { saved = payload; } });
      const original = { id: 'b', text: 'Serie', kind: 'tarea', day: '2026-12-07', repeat };
      modal.open(original);
      check(document.querySelector('[data-mode="repeat"]').textContent === label, 'Etiqueta incorrecta');
      check([...document.querySelectorAll('.add-hint')].some((hint) =>
        !hint.hidden && hint.textContent.includes(label.toLowerCase())), 'Falta explicación de la regla');
      document.querySelector('#addModalText').value = 'Serie editada';
      document.querySelector('form').requestSubmit();
      same(saved?.repeat, repeat, 'Editar el nombre transformó la recurrencia');
      modal.open(original);
      click('.add-weekday-btn[aria-label="Martes"]');
      check(document.querySelector('[data-mode="repeat"]').textContent === 'Repetir cada semana',
        'La etiqueta no refleja la nueva regla');
      document.querySelector('form').requestSubmit();
      same(saved?.repeat, { unit: 'weekdays', days: repeat.unit === 'day' ? [1, 3, 4, 5, 6, 0] : [1, 2] },
        'Cambiar días no genera la regla semanal elegida');
    });
  }

  const blockHarness = () => {
    const data = { subjects: [], things: [{ id: 'b', text: 'Nombre inicial', kind: 'tarea', day: '2026-12-07' }] };
    const saves = [];
    const additions = [];
    const view = createBlockView({
      getData: () => data, getToday: () => '2026-12-07',
      onSaveBlock: (block, patch) => { saves.push(patch); Object.assign(block, patch); },
      onAddSubtask: (...args) => additions.push(args),
    });
    view.open(data.things[0], '2026-12-07');
    return { data, saves, additions, view };
  };
  run('refresh refleja undo externo en el título y cerrar no regraba el nombre anterior', () => {
    const { data, saves, view } = blockHarness();
    data.things[0] = { ...data.things[0], text: 'Nombre deshecho' };
    view.refresh();
    check(document.querySelector('.block-detail-name').textContent === 'Nombre deshecho', 'El título limpio quedó obsoleto');
    click('.block-action-close');
    check(saves.length === 0, 'Cerrar regrabó el título deshecho');
    view.open(data.things[0]);
    data.things[0].text = 'Cambio sin refresh';
    click('.block-action-close');
    check(saves.length === 0, 'Cerrar un campo limpio pisó un cambio externo');
  });
  run('refresh conserva el borrador de nueva subtarea al actualizar el bloque', () => {
    const { data, view } = blockHarness();
    const input = document.querySelector('.block-subadd input');
    input.value = 'Mi borrador';
    data.things[0].text = 'Cambio externo';
    view.refresh();
    check(document.querySelector('.block-detail-name').textContent === 'Cambio externo', 'El título no se actualizó');
    check(document.querySelector('.block-subadd input').value === 'Mi borrador', 'Se perdió el borrador de subtarea');
  });
  run('las subtareas conservan el filtro de aparición y el día al añadir', () => {
    const { data, additions, view } = blockHarness();
    data.things.push(
      { id: 'all', blockId: 'b', text: 'Todas' },
      { id: 'today', blockId: 'b', text: 'Hoy', day: '2026-12-07' },
      { id: 'later', blockId: 'b', text: 'Mañana', day: '2026-12-08' },
    );
    view.refresh();
    same([...document.querySelectorAll('.block-subtxt')].map((node) => node.textContent), ['Todas', 'Hoy'],
      'Se mezclaron apariciones');
    document.querySelector('.block-subadd input').value = 'Nueva';
    document.querySelector('.block-subadd').requestSubmit();
    same([additions[0]?.[0].id, additions[0]?.[1], additions[0]?.[2]], ['b', 'Nueva', '2026-12-07'],
      'Se perdió el día al añadir');
  });
  run('mover una imagen en Notas detiene el auto-scroll al perder foco y no se dispara al infinito', () => {
    const host = document.createElement('section');
    host.id = 'notesView';
    host.style.cssText = 'position:fixed;inset:0;height:400px;overflow-y:auto;';
    document.body.append(host);
    const svg = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#d6a461"/></svg>');
    const note = {
      id: 'n1',
      title: 'Prueba',
      content: Array.from({ length: 24 }, (_, i) => `Linea ${i + 1}`).join('\n') + '\n![img](kora-img://img1)\n',
      attachments: { img1: { dataUrl: svg, x: 10, y: 80, w: 220 } },
    };
    renderNotesView(host, {
      data: { settings: { shortcuts: {} }, notes: [note] },
      activeNoteId: 'n1',
      focusBodyOnOpen: false,
      shortcuts: {},
      onUpdateNote: (_id, patch) => Object.assign(note, patch),
    });

    const origRaf = window.requestAnimationFrame;
    const origCancel = window.cancelAnimationFrame;
    let nextRafId = 1;
    const pendingRafs = new Map();
    window.requestAnimationFrame = (cb) => {
      const id = nextRafId++;
      pendingRafs.set(id, cb);
      return id;
    };
    window.cancelAnimationFrame = (id) => { pendingRafs.delete(id); };
    const stepFrames = (count, stepMs = 16) => {
      let ts = 1000;
      for (let i = 0; i < count; i += 1) {
        ts += stepMs;
        const batch = [...pendingRafs.entries()];
        pendingRafs.clear();
        for (const [, cb] of batch) cb(ts);
      }
    };

    try {
      const img = host.querySelector('.note-image-img');
      const block = host.querySelector('.note-image-block');
      const nr = host.getBoundingClientRect();
      const ir = img.getBoundingClientRect();
      const initialMax = Math.max(0, host.scrollHeight - host.clientHeight);
      const sx = ir.left + 40;
      const sy = ir.top + 40;

      // 1) Mantener la imagen en el borde inferior durante 200 frames no puede disparar el scroll al infinito.
      img.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: sx, clientY: sy }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: sx, clientY: nr.bottom - 10 }));
      stepFrames(200, 16);
      check(host.scrollTop <= initialMax + 125, `El auto-scroll se disparó demasiado: ${host.scrollTop} vs ${initialMax}`);
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 0, clientX: sx, clientY: nr.bottom - 10 }));
      check(!block.classList.contains('is-dragging') && pendingRafs.size === 0, 'El arrastre no se limpió al soltar');

      // 2) Perder el foco (blur) durante un arrastre cancela de inmediato el auto-scroll.
      host.scrollTop = 0;
      const ir2 = img.getBoundingClientRect();
      img.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 2, pointerType: 'mouse', button: 0, buttons: 1, clientX: ir2.left + 30, clientY: ir2.top + 30 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 2, pointerType: 'mouse', button: 0, buttons: 1, clientX: ir2.left + 30, clientY: nr.bottom - 10 }));
      window.dispatchEvent(new Event('blur'));
      const scrollAtBlur = host.scrollTop;
      stepFrames(60, 16);
      check(!block.classList.contains('is-dragging'), 'Siguió en estado is-dragging tras blur');
      check(host.scrollTop === scrollAtBlur && pendingRafs.size === 0, 'La cámara siguió moviéndose tras blur');
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancel;
    }
  });
  return results;
}

if (process.versions.electron) {
  const { app, BrowserWindow } = await import('electron');
  app.disableHardwareAcceleration();
  // Un await de app.whenReady() en el nivel superior bloquea el arranque de Electron.
  app.whenReady().then(async () => {
    try {
      const window = new BrowserWindow({ show: false });
      window.webContents.session.webRequest.onBeforeRequest((details, callback) =>
        callback({ cancel: details.url.endsWith('/ui/app.js') }));
      await window.loadFile(fileURLToPath(new URL('../ui/index.html', import.meta.url)));
      const results = await window.webContents.executeJavaScript(`(${checkEditors.toString()})()`);
      console.log(`EDITOR_RESULTS:${JSON.stringify(results)}`);
      app.exit(0);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
} else {
  const { default: test } = await import('node:test');
  const { default: assert } = await import('node:assert/strict');
  const { spawnSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const os = await import('node:os');
  test('regresiones de editores con validación y eventos DOM nativos de Electron', async (t) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const require = createRequire(import.meta.url);
    let executable = require('electron');
    const original = path.dirname(executable);
    if (fs.existsSync(path.join(original, 'resources', 'app'))) {
      const runtime = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode',
        `kora-electron-${require('electron/package.json').version}`);
      executable = path.join(runtime, path.basename(executable));
      if (!fs.existsSync(executable)) fs.cpSync(original, runtime, {
        recursive: true,
        filter: (source) => source !== path.join(original, 'resources', 'app'),
      });
    }
    const child = spawnSync(executable, [fileURLToPath(import.meta.url)], {
      env, encoding: 'utf8', timeout: 60_000,
    });
    assert.equal(child.status, 0, child.error?.message || child.stderr || child.stdout);
    const resultLine = child.stdout.split(/\r?\n/).find((line) => line.startsWith('EDITOR_RESULTS:'));
    assert.ok(resultLine, child.stdout);
    const results = JSON.parse(resultLine.slice('EDITOR_RESULTS:'.length));
    assert.equal(results.length, 7);
    for (const result of results) {
      await t.test(result.name, () => assert.equal(result.ok, true, result.error));
    }
  });
}
