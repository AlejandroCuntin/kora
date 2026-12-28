// Selector de color propio de Kora (táctil y de escritorio, sin diálogos nativos rotos).

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function hsvToHex(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return { h: 210, s: 0.65, v: 0.85 };
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

const QUICK_TONES = [
  '#e06c75', '#d9935f', '#e5c07b', '#6ab08c',
  '#56b6c2', '#6aa6e8', '#9d8df1', '#d178a7',
];

let pickerDialog = null;

function ensurePickerDialog() {
  if (pickerDialog) return pickerDialog;
  const dialog = document.createElement('dialog');
  dialog.id = 'koraColorPickerDialog';
  dialog.className = 'clean-dialog edit-dialog kora-color-dialog';
  dialog.setAttribute('aria-labelledby', 'koraColorPickerTitle');

  dialog.innerHTML = `
    <div class="clean-dialog-body kora-color-body">
      <h2 id="koraColorPickerTitle">Elegir color</h2>
      <div class="kora-cp-pad" id="koraCpPad" role="slider" aria-label="Saturación y brillo" tabindex="0">
        <div class="kora-cp-pad-white"></div>
        <div class="kora-cp-pad-black"></div>
        <div class="kora-cp-thumb" id="koraCpThumb"></div>
      </div>
      <div class="kora-cp-hue-wrap">
        <div class="kora-cp-hue" id="koraCpHue" role="slider" aria-label="Tono" tabindex="0">
          <div class="kora-cp-hue-thumb" id="koraCpHueThumb"></div>
        </div>
      </div>
      <div class="kora-cp-preview-row">
        <span class="kora-cp-preview-swatch" id="koraCpPreview"></span>
        <input type="text" class="settings-input kora-cp-hex" id="koraCpHex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Código hexadecimal" />
      </div>
      <div class="kora-cp-quick" id="koraCpQuick"></div>
      <div class="clean-dialog-footer kora-color-footer">
        <button type="button" class="primary-btn" id="koraCpApply">Aplicar</button>
        <button type="button" class="add-cancel-btn" id="koraCpCancel">Cancelar</button>
      </div>
    </div>
  `;
  document.body.append(dialog);
  pickerDialog = dialog;
  return dialog;
}

export function openKoraColorPicker(initialHex, onApply) {
  const dialog = ensurePickerDialog();
  const pad = dialog.querySelector('#koraCpPad');
  const thumb = dialog.querySelector('#koraCpThumb');
  const hueBar = dialog.querySelector('#koraCpHue');
  const hueThumb = dialog.querySelector('#koraCpHueThumb');
  const preview = dialog.querySelector('#koraCpPreview');
  const hexInput = dialog.querySelector('#koraCpHex');
  const quickHost = dialog.querySelector('#koraCpQuick');
  const applyBtn = dialog.querySelector('#koraCpApply');
  const cancelBtn = dialog.querySelector('#koraCpCancel');

  let { h, s, v } = hexToHsv(initialHex);

  const syncUI = (skipHexInput = false) => {
    const hex = hsvToHex(h, s, v);
    pad.style.background = `hsl(${Math.round(h)}, 100%, 50%)`;
    thumb.style.left = `${(s * 100).toFixed(2)}%`;
    thumb.style.top = `${((1 - v) * 100).toFixed(2)}%`;
    thumb.style.background = hex;
    hueThumb.style.left = `${((h / 360) * 100).toFixed(2)}%`;
    hueThumb.style.background = `hsl(${Math.round(h)}, 100%, 50%)`;
    preview.style.background = hex;
    if (!skipHexInput) hexInput.value = hex.toUpperCase();
  };

  quickHost.replaceChildren();
  for (const tone of QUICK_TONES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kora-cp-quick-btn';
    btn.style.background = tone;
    btn.setAttribute('aria-label', `Color ${tone}`);
    btn.onclick = () => {
      ({ h, s, v } = hexToHsv(tone));
      syncUI();
    };
    quickHost.append(btn);
  }

  const updatePadFromEvent = (ev) => {
    const rect = pad.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    s = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    v = clamp(1 - (ev.clientY - rect.top) / rect.height, 0, 1);
    syncUI();
  };

  const updateHueFromEvent = (ev) => {
    const rect = hueBar.getBoundingClientRect();
    if (!rect.width) return;
    h = clamp(((ev.clientX - rect.left) / rect.width) * 360, 0, 359.9);
    syncUI();
  };

  const bindDrag = (el, onPoint) => {
    el.onpointerdown = (ev) => {
      ev.preventDefault();
      try { el.setPointerCapture(ev.pointerId); } catch {}
      onPoint(ev);
      const onMove = (mEv) => { mEv.preventDefault(); onPoint(mEv); };
      const onEnd = () => {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onEnd);
        el.removeEventListener('pointercancel', onEnd);
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onEnd);
      el.addEventListener('pointercancel', onEnd);
    };
  };

  bindDrag(pad, updatePadFromEvent);
  bindDrag(hueBar, updateHueFromEvent);

  hexInput.oninput = () => {
    const val = hexInput.value.trim();
    if (/^#[0-9a-f]{6}$/i.test(val)) {
      ({ h, s, v } = hexToHsv(val));
      syncUI(true);
    }
  };

  const close = () => {
    if (dialog.open) dialog.close();
  };

  cancelBtn.onclick = close;
  applyBtn.onclick = () => {
    const hex = hsvToHex(h, s, v);
    close();
    onApply?.(hex);
  };
  dialog.onclick = (ev) => {
    if (ev.target === dialog) close();
  };

  syncUI();
  if (!dialog.open) dialog.showModal();
}

export function installCustomColorPickers() {
  document.addEventListener('click', (ev) => {
    const input = ev.target instanceof HTMLInputElement && ev.target.type === 'color' && ev.target.classList.contains('act-swatch-custom-input')
      ? ev.target
      : null;
    if (!input) return;
    ev.preventDefault();
    ev.stopPropagation();
    openKoraColorPicker(input.value || '#6aa6e8', (hex) => {
      input.value = hex;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, true);
}
