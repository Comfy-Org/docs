// "Build with Comfy Router" card under the table of contents, on Comfy Router pages only.
// Mintlify is a single-page app, so the card is re-checked on every route change and re-render.
(function () {
  'use strict';

  var ROUTER_PATH = /^\/(?:(?:zh|ja|ko|es|ru|de)\/)?development\/comfy-router(?:\/|$)/;
  var CARD_ID = 'router-cta';
  var KEY_URL = 'https://platform.comfy.org/profile/api-keys?onboarding=router';
  var PRICING_URL = 'https://router.comfy.org/pricing/';

  function addStyles() {
    if (document.getElementById('router-cta-styles')) return;
    var style = document.createElement('style');
    style.id = 'router-cta-styles';
    style.textContent = [
      '#router-cta { margin: 1.5rem 1rem 0 0; padding: 1rem; border-radius: 12px; border: 1px solid rgba(73, 55, 139, 0.25); background: rgba(73, 55, 139, 0.06); font-size: 0.875rem; line-height: 1.45; }',
      '#router-cta .router-cta-title { margin: 0 0 0.375rem; font-weight: 600; font-size: 1rem; color: #151417; }',
      '#router-cta .router-cta-body { margin: 0 0 0.875rem; color: #4b4955; }',
      '#router-cta a { display: block; text-align: center; padding: 0.5rem 0.75rem; border-radius: 8px; font-weight: 600; text-decoration: none; }',
      '#router-cta a + a { margin-top: 0.5rem; }',
      '#router-cta .router-cta-primary { background: #49378b; color: #ffffff; }',
      '#router-cta .router-cta-primary:hover { background: #3b2c73; }',
      '#router-cta .router-cta-secondary { border: 1px solid rgba(73, 55, 139, 0.35); color: #49378b; }',
      '#router-cta .router-cta-secondary:hover { background: rgba(73, 55, 139, 0.08); }',
      '#router-cta a:focus-visible { outline: 2px solid #49378b; outline-offset: 2px; }',
      'html.dark #router-cta { border-color: rgba(242, 255, 89, 0.22); background: rgba(242, 255, 89, 0.04); }',
      'html.dark #router-cta .router-cta-title { color: #f7f6f9; }',
      'html.dark #router-cta .router-cta-body { color: #b9b6c3; }',
      'html.dark #router-cta .router-cta-primary { background: #f2ff59; color: #151417; }',
      'html.dark #router-cta .router-cta-primary:hover { background: #e3f03f; }',
      'html.dark #router-cta .router-cta-secondary { border-color: rgba(242, 255, 89, 0.35); color: #f2ff59; }',
      'html.dark #router-cta .router-cta-secondary:hover { background: rgba(242, 255, 89, 0.08); }',
      'html.dark #router-cta a:focus-visible { outline-color: #f2ff59; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function link(href, text, className) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    a.className = className;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  function buildCard() {
    var card = document.createElement('aside');
    card.id = CARD_ID;
    card.setAttribute('aria-label', 'Get started with Comfy Router');
    var title = document.createElement('p');
    title.className = 'router-cta-title';
    title.textContent = 'Build with Comfy Router';
    var body = document.createElement('p');
    body.className = 'router-cta-body';
    body.textContent = 'One API key for hosted image, video, audio, 3D and text models. Pay per use, with no subscription.';
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(link(KEY_URL, 'Get an API key', 'router-cta-primary'));
    card.appendChild(link(PRICING_URL, 'See pricing', 'router-cta-secondary'));
    return card;
  }

  function sync() {
    var existing = document.getElementById(CARD_ID);
    if (!ROUTER_PATH.test(window.location.pathname)) {
      if (existing) existing.remove();
      return;
    }
    // Place the card right after the "On this page" list, inside the TOC's scroll area,
    // so it follows the headings instead of sinking below the scroll viewport.
    var list = document.getElementById('table-of-contents-content');
    if (!list) return;
    var anchor = list.closest('nav') || list;
    var container = anchor.parentElement;
    if (!container) return;
    if (existing && existing.previousElementSibling === anchor) return;
    if (existing) existing.remove();
    addStyles();
    container.insertBefore(buildCard(), anchor.nextSibling);
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(function () {
      scheduled = false;
      sync();
    });
  }

  function start() {
    sync();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', schedule);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
