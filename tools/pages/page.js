// tools/pages/page.js — läuft in den erzeugten Seiten: Türstatus und „heute“ nachtragen (alles andere steht schon im HTML).
// Steht als klassisches Skript in jeder Seite; `T` = Texte der Sprache.
(function () {
  var mark = function (id, spaces) {   // „Jetzt offen: A, B“ über der Liste
    var box = document.getElementById(id);
    if (!box || !spaces.length) return;
    spaces.forEach(function (li, i) {
      var link = li.querySelector('a').cloneNode(true);
      box.append(i ? ', ' : ' ', link);
    });
    box.hidden = false;
  };
  var today = document.querySelectorAll('[data-day="' + new Date().getDay() + '"]');
  today.forEach(function (el) { el.append(' (' + T.today + ')'); });
  mark('today', [].map.call(today, function (el) { return el.closest('.space'); }).filter(Boolean));

  var doors = document.querySelectorAll('[data-door]');
  if (!doors.length) return;
  fetch('/status.json').then(function (r) { return r.json(); }).then(function (data) {
    var open = [];
    doors.forEach(function (el) {
      var status = (data.spaces[el.dataset.door] || {}).status;
      if (status !== true && status !== false) return;
      el.textContent = status ? T.open : T.closed;
      el.className = status ? 'status open' : 'status';
      if (status && el.closest('.space')) open.push(el.closest('.space'));
    });
    mark('open', open);
  }).catch(function () { /* ohne Status bleibt die Seite vollständig */ });
})();
