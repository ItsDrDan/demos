/* Canvas embed helper for the Demo Library. Copied from ItsDrDan/games brand/embed.js (2026-11-19)
   without its "Rate this game" feedback loader. In an iframe it posts Canvas's lti.frameResize message
   so the page grows with Canvas instead of scrolling inside its own box. Standalone it does nothing. */
(function () {
  if (window.parent === window) return;                 // standalone page: nothing to do
  var root = document.documentElement, lastSent = 0, pending = false, honored = false, lastY = 0, pointerSeen = false;
  root.classList.add('dd-embedded');
  // A page with body{min-height:100vh} is always at least as tall as its frame, so it could never shrink back. Drop that floor.
  // flow-root keeps a child's top/bottom margin inside the body box, so the measured height includes it.
  var base = document.createElement('style');
  base.textContent = 'html.dd-embedded,html.dd-embedded body{min-height:0!important}html.dd-embedded body{display:flow-root}';
  (document.head || root).appendChild(base);

  function pageHeight() {
    // Measure the body box, not scrollHeight: scrollHeight is never smaller than the frame, so it would ratchet up forever.
    var b = document.body; if (!b) return 0;
    var cs = getComputedStyle(b);
    return Math.ceil(b.getBoundingClientRect().height + parseFloat(cs.marginTop || 0) + parseFloat(cs.marginBottom || 0));
  }
  function sync() {
    pending = false;
    var h = pageHeight(); if (!h) return;
    if (Math.abs(h - lastSent) < 2) return;
    lastSent = h;
    var before = window.innerHeight, asked = h;
    try { window.parent.postMessage({ subject: 'lti.frameResize', height: h }, '*'); } catch (e) {}
    // Switch on the embedded tweaks (incl. overflow:hidden) only once the host has really resized the frame for us:
    // the frame height must have changed after this message AND now match what we asked for. A frame that merely
    // happens to be about the right height already (the Study Hub's fixed 80vh player) does not count: that locked
    // scrolling in Mole-ky Way! on a laptop when its title screen came within 40 px of the frame (2026-12-16).
    setTimeout(function () {
      var now = window.innerHeight;
      if (!honored && Math.abs(now - before) >= 2 && Math.abs(now - asked) < 40) enable();
    }, 400);
  }
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(sync); }

  /* Once the frame equals the content, "fixed" and "vh" mean the whole game, not what the student can see.
     Park toasts, modals and the confetti canvas near where the student last clicked instead. */
  function enable() {
    honored = true; root.classList.add('dd-autosize');
    var css = document.createElement('style');
    css.textContent =
      'html.dd-autosize{overflow:hidden}' +
      'html.dd-autosize .toasts{position:absolute;bottom:auto;right:16px}' +
      'html.dd-autosize dialog[open]{position:absolute;margin:0 auto;max-height:640px}' +
      'html.dd-autosize dialog .modal-body{max-height:calc(640px - 64px)}' +
      'html.dd-autosize #celebrationCanvas{position:absolute;height:640px;width:100%}' +
      'html.dd-autosize dialog iframe{max-height:480px}';
    document.head.appendChild(css);
    placeToasts(); adoptFloaters(document.body); schedule();
  }

  /* Older games use their own position:fixed toasts, overlays and confetti layers (not .toasts / #celebrationCanvas).
     In a frame as tall as the game, those would land at the bottom or middle of the whole game, out of sight.
     Turn each one into an absolutely placed box near the student's last tap. */
  var floaters = [];
  function isFloater(el) {
    if (!el || el.nodeType !== 1 || el.tagName === 'DIALOG' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return false;
    if (el.dataset.ddFloat || getComputedStyle(el).position !== 'fixed') return false;
    for (var a = el.parentElement; a && a !== document.body; a = a.parentElement) {   // only boxes positioned against the page
      if (getComputedStyle(a).position !== 'static' || a.tagName === 'DIALOG') return false;
    }
    return true;
  }
  function adoptFloaters(scope) {
    if (!scope || scope.nodeType !== 1) return;
    var list = [scope].concat(Array.prototype.slice.call(scope.querySelectorAll('*')));
    for (var i = 0; i < list.length; i++) {
      var el = list[i]; if (!isFloater(el)) continue;
      var cs = getComputedStyle(el),
          inset = cs.top !== 'auto' && cs.bottom !== 'auto' && parseFloat(cs.top) <= 1 && parseFloat(cs.bottom) <= 1,   // inset:0 overlay, even while hidden
          big = inset || el.getBoundingClientRect().height > Math.min(window.innerHeight, pageHeight()) * 0.8;
      el.dataset.ddFloat = big ? 'cover' : 'note';
      el.style.setProperty('position', 'absolute', 'important');
      el.style.setProperty('bottom', 'auto', 'important');
      if (big) { el.style.setProperty('height', '640px', 'important'); el.style.setProperty('max-height', '640px', 'important'); }
      floaters.push(el); placeFloater(el);
    }
  }
  function placeFloater(el) {
    var cover = el.dataset.ddFloat === 'cover';
    el.style.setProperty('top', anchorY(cover ? 640 : Math.max(el.offsetHeight, 80)) + 'px', 'important');
  }
  function placeFloaters() { for (var i = 0; i < floaters.length; i++) if (floaters[i].isConnected) placeFloater(floaters[i]); }
  function anchorY(box) {            // top edge for a floating box, near the last tap, kept inside the page
    var y = pointerSeen ? lastY : 0, h = Math.max(pageHeight(), 1);
    return Math.max(0, Math.min(y - (box || 0) / 2, h - (box || 0)));
  }
  function placeToasts() {
    var t = document.querySelector('.toasts'); if (t) t.style.top = anchorY(120) + 'px';
  }
  function placeDialog(d) {
    if (!d.open) return;
    d.style.top = anchorY(Math.min(640, pageHeight())) + 'px';
    try { d.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }
  function placeCanvas() {
    var c = document.getElementById('celebrationCanvas'); if (c && !c.hidden) c.style.top = anchorY(640) + 'px';
  }
  // A tap or focus INSIDE a floating overlay is not a new place on the page. Re-placing the overlay there would slide
  // its button out from under the pointer between press and release, so the click misses (Station Rotation's
  // "I'm at Station N" needed 3-5 clicks in Canvas).
  function inFloater(t) { return !!(t && t.closest && t.closest('[data-dd-float],dialog,.toasts')); }
  document.addEventListener('pointerdown', function (e) { if (inFloater(e.target)) return; lastY = e.pageY; pointerSeen = true; if (honored) placeFloaters(); }, true);
  document.addEventListener('focusin', function (e) {
    var t = e.target; if (!t || !t.getBoundingClientRect || inFloater(t)) return;   // focus moving into a modal or overlay is not a new place on the page
    { lastY = t.getBoundingClientRect().top + window.scrollY; pointerSeen = true; if (honored) placeFloaters(); }
  }, true);

  function start() {
    sync();
    if (window.ResizeObserver) { var ro = new ResizeObserver(schedule); ro.observe(root); if (document.body) ro.observe(document.body); }
    new MutationObserver(function (muts) {
      schedule();
      if (!honored) return;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i], t = m.target;
        if (m.type === 'attributes' && t.tagName === 'DIALOG' && m.attributeName === 'open') placeDialog(t);
        if (m.type === 'attributes' && t.id === 'celebrationCanvas' && m.attributeName === 'hidden') placeCanvas();
        if (m.type === 'childList' && t.classList && t.classList.contains('toasts')) placeToasts();
        if (m.type === 'childList') for (var j = 0; j < m.addedNodes.length; j++) adoptFloaters(m.addedNodes[j]);
        if (m.type === 'attributes' && t.dataset && t.dataset.ddFloat && m.attributeName === 'class') placeFloater(t);
      }
    }).observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
    window.addEventListener('resize', schedule);
    setTimeout(sync, 500); setTimeout(sync, 1500); setTimeout(sync, 3000);   // fonts/images landing late
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
