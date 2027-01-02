/* NextMove India: remembers how a visitor arrived, so each demo enquiry records its source. */
(function () {
  var KEY = 'nmi_source';
  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch (e) { return null; }
  }
  function detect() {
    var q = new URLSearchParams(location.search);
    var source = q.get('utm_source');
    if (source) {
      source = [source, q.get('utm_medium'), q.get('utm_campaign')].filter(Boolean).join(' / ');
    } else {
      var host = '';
      try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
      source = !host ? 'direct or unknown' : host === location.hostname.replace(/^www\./, '') ? 'website' : host;
    }
    return { source: source.slice(0, 100), page: location.pathname.slice(0, 100) };
  }
  var current = read();
  if (!current || new URLSearchParams(location.search).get('utm_source')) {
    current = detect();
    try { sessionStorage.setItem(KEY, JSON.stringify(current)); } catch (e) {}
  }
  window.nmiSource = function () { return current; };

  // script.js already counts WhatsApp clicks on the pages that load it.
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[href*="wa.me"]');
    if (link && !window.handleFormSubmit && typeof window.gtag === 'function') {
      window.gtag('event', 'whatsapp_click', { event_category: 'lead', page: location.pathname });
    }
  });
})();
