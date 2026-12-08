/* Selectores de elección única con la misma gramática visual que «Ámbito · marque los países».
   Mejora progresiva: cada <select> nativo se oculta (sigue siendo la fuente de verdad, con su evento
   `change`) y se sustituye por un desplegable con botones de opción (radio), buscador a partir de
   8 opciones y encabezados por grupo. Elegir una opción la marca y cierra el desplegable. */
(function () {
  'use strict';
  var SKIP = '.ms-pop, .ssel';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function label(sel) { var o = sel.options[sel.selectedIndex]; return o ? o.textContent : ''; }
  function build(sel) {
    var d = document.createElement('details'); d.className = 'ssel';
    d.innerHTML = '<summary><span class="ms-sum"></span></summary><div class="ms-pop"></div>';
    var caption = sel.labels[0];
    if (caption && caption.id && sel.id) {
      var selected = d.querySelector('.ms-sum');
      selected.id = sel.id + '-selected';
      d.querySelector('summary').setAttribute('aria-labelledby', caption.id + ' ' + selected.id);
    }
    sel.parentNode.insertBefore(d, sel.nextSibling);
    sel.classList.add('ssel-native'); sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');
    d._sel = sel; sel._ssel = d; refresh(d);
    d.addEventListener('toggle', function () { if (d.open) { fill(d); var q = d.querySelector('.ms-q'); if (q) q.focus(); } });
    return d;
  }
  function refresh(d) {
    var s = d._sel, t = d.querySelector('.ms-sum'), txt = label(s) || '—';
    if (t.textContent !== txt) t.textContent = txt;
    d.classList.toggle('dis', s.disabled);
  }
  function fill(d) {
    var s = d._sel, pop = d.querySelector('.ms-pop'), h = '', grp = null, n = s.options.length, cur = s.selectedIndex;
    if (n > 8) h += '<input type="text" class="ms-q" placeholder="Buscar…" aria-label="Buscar">';
    h += '<div class="ms-list" role="radiogroup">';
    [].forEach.call(s.options, function (o, i) {
      if (o.hidden) return;
      var g = o.parentNode.tagName === 'OPTGROUP' ? o.parentNode.label : null;
      if (g !== grp) { grp = g; if (g) h += '<div class="ms-grp">' + esc(g) + '</div>'; }
      var dis = o.disabled, why = dis && / — /.test(o.textContent) ? o.textContent.split(' — ').slice(1).join(' — ') : '';
      var txt = why ? o.textContent.split(' — ')[0] : o.textContent;
      h += '<label' + (dis ? ' class="dis"' : '') + ' data-t="' + esc((o.textContent + ' ' + o.value).toLowerCase()) + '"><input type="radio" name="ssel" data-i="' + i + '"' + (i === cur ? ' checked' : '') + (dis ? ' disabled' : '') + '><span>' + esc(txt) + (why ? '<small class="why-dis">' + esc(why) + '</small>' : '') + '</span></label>';
    });
    pop.innerHTML = h + '</div>';
    var c = pop.querySelector('input:checked'); if (c && c.scrollIntoView) { var l = pop.querySelector('.ms-list'); l.scrollTop = Math.max(0, c.parentNode.offsetTop - 60); }
  }
  function scan(root) {
    [].forEach.call((root || document).querySelectorAll('select'), function (s) {
      if (s.multiple || s.size > 1 || s._ssel || s.closest(SKIP) || !s.parentNode) return;
      build(s);
    });
    [].forEach.call((root || document).querySelectorAll('details.ssel'), function (d) { if (!d._sel || !d._sel.isConnected) { d.remove(); return; } refresh(d); });
  }
  document.addEventListener('change', function (e) {
    var r = e.target.closest && e.target.closest('details.ssel input[type=radio]');
    if (r) {
      var d = r.closest('details.ssel'), s = d._sel; s.selectedIndex = +r.getAttribute('data-i');
      d.open = false; refresh(d);
      s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (e.target.tagName === 'SELECT' && e.target._ssel) refresh(e.target._ssel);
  });
  document.addEventListener('input', function (e) {
    var q = e.target.closest && e.target.closest('details.ssel input.ms-q'); if (!q) return;
    var v = q.value.toLowerCase().trim();
    [].forEach.call(q.closest('.ms-pop').querySelectorAll('.ms-list label'), function (l) { l.style.display = !v || l.getAttribute('data-t').indexOf(v) >= 0 ? '' : 'none'; });
  });
  document.addEventListener('click', function (e) {
    [].forEach.call(document.querySelectorAll('details.ssel[open]'), function (x) { if (!x.contains(e.target)) x.open = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') [].forEach.call(document.querySelectorAll('details.ssel[open]'), function (x) { x.open = false; x.querySelector('summary').focus(); });
  });
  var pend = false;
  new MutationObserver(function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; scan(); }); })
    .observe(document.body, { childList: true, subtree: true });
  scan();
})();
