// Language choice, shared by every page. Loaded in <head> without defer, so the
// right language is set before anything is painted.
(function(){
  var LANGS = ['pl', 'es', 'en'];
  var root = document.documentElement;
  var known = function(l){ return LANGS.indexOf(l) !== -1 ? l : null; };

  function saved(){
    try { return known(localStorage.getItem('lang')); } catch (e) { return null; }
  }
  // First visit: guess from the phone's languages, then from the country its clock is set to.
  // Phones in English (or another language) in Poland or Spain get Polish or Spanish.
  // Uses no location permission and no outside service.
  var SPEAKS = { pl:'pl', es:'es', ca:'es', gl:'es', eu:'es' }; // Catalan/Valencian, Galician, Basque read Spanish
  var ZONES = {
    'Europe/Warsaw':'pl', 'Poland':'pl',
    'Europe/Madrid':'es', 'Atlantic/Canary':'es', 'Africa/Ceuta':'es'
  };
  function guess(){
    var prefs = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < prefs.length; i++) {
      var l = SPEAKS[prefs[i].split('-')[0].toLowerCase()];
      if (l) return l;
    }
    try { return ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone] || 'en'; } catch (e) { return 'en'; }
  }
  // ?lang=pl in a link wins, so an invitation can point straight at one language.
  var fromLink = known(new URLSearchParams(location.search).get('lang'));

  function apply(lang){
    root.lang = lang;
    root.dataset.lang = lang;
    var title = document.querySelector('title');
    if (title && title.dataset[lang]) document.title = title.dataset[lang];
    document.querySelectorAll('[data-lang-button]').forEach(function(b){
      b.setAttribute('aria-pressed', String(b.lang === lang));
    });
  }
  function remember(lang){
    try { localStorage.setItem('lang', lang); } catch (e) { /* private mode: lasts for this page only */ }
  }

  var current = fromLink || saved() || guess();
  remember(current); // so the guess doesn't change when a guest travels to Spain
  apply(current);

  document.addEventListener('DOMContentLoaded', function(){
    apply(current);
    document.querySelectorAll('[data-lang-button]').forEach(function(b){
      b.addEventListener('click', function(){
        current = b.lang;
        remember(current);
        // drop ?lang= so a reload keeps the language just picked
        var url = new URL(location.href);
        if (url.searchParams.has('lang')) {
          url.searchParams.delete('lang');
          try { history.replaceState(null, '', url); } catch (e) { /* file:// */ }
        }
        apply(current);
      });
    });
  });
})();
