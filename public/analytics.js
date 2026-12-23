/* Optional first-party analytics. Loaded only after the visitor allows analytics. */
(function () {
  if (window.enPassantAnalytics && window.enPassantAnalytics.__ready) return;

  var enabled = true;
  var queue = [];

  function send(name, path) {
    if (!enabled) return;
    try {
      fetch('/api/analytics/collect', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(name).slice(0, 40), path: path || '/' }),
      }).catch(function () {
        /* Analytics must never break the app. */
      });
    } catch (error) {
      /* Ignore network errors. */
    }
  }

  var api = {
    __ready: true,
    track: function (name, path) {
      var value = path || window.location.pathname + window.location.hash || '/';
      if (!enabled) return;
      if (!name) return;
      queue.push([name, value]);
      if (queue.length > 30) queue.shift();
      send(name, value);
    },
    disable: function () {
      enabled = false;
      queue = [];
    },
    enable: function () {
      enabled = true;
    },
    pending: function () {
      return queue.slice();
    },
  };

  window.enPassantAnalytics = api;

  // The consent gate can revoke analytics later without reloading the page.
  window.addEventListener('enpassant:analytics-disabled', function () {
    enabled = false;
    queue = [];
  });
})();
