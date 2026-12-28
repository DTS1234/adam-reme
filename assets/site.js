// Language choice, shared by every page. Loaded in <head> without defer, so the
// right language is set before anything is painted.
(function(){
  var LANGS = ['pl', 'es', 'en'];
  var root = document.documentElement;
  var known = function(l){ return LANGS.indexOf(l) !== -1 ? l : null; };

  function saved(){
    try { return known(localStorage.getItem('lang')); } catch (e) { return null; }
  }
  function fromBrowser(){
    var prefs = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < prefs.length; i++) {
      var l = known(prefs[i].slice(0, 2).toLowerCase());
      if (l) return l;
    }
    return null;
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

  var current = fromLink || saved() || fromBrowser() || 'en';
  if (fromLink) remember(fromLink);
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
