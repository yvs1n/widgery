const timers = new WeakMap();
let lastAnnouncement = '';

function reportCopy(button, ok) {
  const tip = button.nextElementSibling;
  clearTimeout(timers.get(button));
  button.removeAttribute('data-copied');
  button.removeAttribute('data-failed');

  let message = ok ? 'Copied' : 'Copy failed';
  if (message === lastAnnouncement) message += '\u00A0';
  lastAnnouncement = message;

  if (tip) tip.textContent = '';
  void button.offsetWidth;
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
  if (tip) requestAnimationFrame(() => (tip.textContent = message));

  timers.set(
    button,
    setTimeout(() => {
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');
      if (tip) tip.textContent = '';
    }, 2000)
  );
}

async function copyTarget(button, target) {
  const text = target.matches('input, textarea') ? target.value : target.innerText.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    reportCopy(button, true);
  } catch {
    reportCopy(button, false);
  }
}

document.addEventListener(
  'command',
  (event) => {
    if (event.command.startsWith('--copy')) {
      copyTarget(event.source, event.target);
    }
  },
  true
);

if (!('CommandEvent' in window)) {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented) return;
    const button = event.target.closest('button[command^="--copy"]');
    if (!button) return;
    const target = document.getElementById(button.getAttribute('commandfor'));
    if (target) copyTarget(button, target);
  });
}

// Tab switcher: Home Screen vs Lock Screen previews
const tabs = document.querySelectorAll('.seg-btn[data-tab]');
const homePanel = document.getElementById('panel-home');
const lockPanel = document.getElementById('panel-lock');

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const selected = tab.dataset.tab;
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    if (homePanel && lockPanel) {
      homePanel.hidden = selected !== 'home';
      lockPanel.hidden = selected !== 'lock';
    }
  });
});

// Glass Mode switcher: iOS 26 Clear vs Frosted Dark
const glassBtns = document.querySelectorAll('.seg-btn[data-glass]');
const stage = document.getElementById('stage-wallpaper');

glassBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.glass;
    glassBtns.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    if (stage) stage.dataset.glass = mode;
  });
});

// 12-Column Designer Grid Overlay Toggle
const gridToggle = document.getElementById('grid-toggle');
const gridOverlay = document.getElementById('grid-overlay');

if (gridToggle && gridOverlay) {
  gridToggle.addEventListener('click', () => {
    const active = gridToggle.getAttribute('aria-pressed') === 'true';
    gridToggle.setAttribute('aria-pressed', String(!active));
    gridOverlay.hidden = active;
  });
}
