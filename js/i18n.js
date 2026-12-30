// i18n: detect/render/switch. localStorage > navigator.language > en
(function () {
    'use strict';

    var STORAGE_KEY = 'lang';
    var SUPPORTED = ['en', 'zh-Hans', 'zh-Hant'];

    // Dictionaries live in js/i18n/<lang>.js and only the one in use is
    // downloaded: the host does not compress, and all three are 230 KB.
    var DICTS = window.GoGBADict = window.GoGBADict || {};
    var BASE = document.currentScript.src.replace(/[^/]*$/, 'i18n/');
    var pending = {};

    function load(lang) {
        if (DICTS[lang]) return Promise.resolve();
        if (!pending[lang]) {
            pending[lang] = new Promise(function (resolve, reject) {
                var s = document.createElement('script');
                s.src = BASE + lang + '.js';
                s.onload = resolve;
                s.onerror = function () {
                    delete pending[lang];
                    s.remove();
                    reject(new Error('dictionary failed to load: ' + lang));
                };
                document.head.appendChild(s);
            });
        }
        return pending[lang];
    }

    function getStoredLang() {
        try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    }

    function mapNavigatorLang() {
        var l = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
        if (l.indexOf('zh') === 0) {
            if (l.indexOf('tw') > -1 || l.indexOf('hk') > -1 || l.indexOf('mo') > -1 || l.indexOf('hant') > -1) {
                return 'zh-Hant';
            }
            return 'zh-Hans';
        }
        return 'en';
    }

    // A page may serve only some languages — premium.html sells the
    // activation-code build and exists in Chinese alone. It declares that with
    // <html data-langs="zh-Hans,zh-Hant">, and a language outside the set falls
    // back to the first one listed rather than rendering half-translated.
    function pageLangs() {
        var attr = document.documentElement.getAttribute('data-langs');
        if (!attr) return SUPPORTED;
        var allowed = attr.split(',').map(function (s) { return s.trim(); })
            .filter(function (s) { return SUPPORTED.indexOf(s) > -1; });
        return allowed.length ? allowed : SUPPORTED;
    }

    function resolveLang() {
        var allowed = pageLangs();
        var stored = getStoredLang();
        if (allowed.indexOf(stored) > -1) return stored;
        var mapped = mapNavigatorLang();
        return allowed.indexOf(mapped) > -1 ? mapped : allowed[0];
    }

    function t(lang, key) {
        var dict = DICTS[lang];
        return dict && key in dict ? dict[key] : null;
    }

    function render(lang) {
        // Elements that only make sense in one language. The activation-code
        // page serves mainland Android users; showing it in English would sell
        // to iOS and Play visitors who cannot redeem it.
        var scoped = document.querySelectorAll('[data-lang-only]');
        for (var n = 0; n < scoped.length; n++) {
            // Comma-separated, so one element can list several languages: an
            // activation code means something to both Simplified and
            // Traditional readers, and binding one would hide it from the other.
            var only = scoped[n].getAttribute('data-lang-only').split(',');
            scoped[n].hidden = only.indexOf(lang) === -1;
            // A hidden video would go on playing its sound.
            if (scoped[n].hidden && scoped[n].pause) scoped[n].pause();
        }

        // Shown only to readers this page has no copy for. A Chinese-only page
        // resolves `lang` to Chinese whatever the browser asks for, so the test
        // is what the reader actually requested, not what we rendered.
        var foreign = document.querySelectorAll('[data-lang-unless]');
        if (foreign.length) {
            var wanted = getStoredLang() || mapNavigatorLang();
            for (var f = 0; f < foreign.length; f++) {
                var unless = foreign[f].getAttribute('data-lang-unless').split(',');
                foreign[f].hidden = unless.indexOf(wanted) > -1;
            }
        }

        var nodes = document.querySelectorAll('[data-i18n]');
        for (var i = 0; i < nodes.length; i++) {
            var key = nodes[i].getAttribute('data-i18n');
            var val = t(lang, key);
            if (val !== null) nodes[i].textContent = val;
        }
        var htmlNodes = document.querySelectorAll('[data-i18n-html]');
        for (var j = 0; j < htmlNodes.length; j++) {
            var hkey = htmlNodes[j].getAttribute('data-i18n-html');
            var hval = t(lang, hkey);
            if (hval !== null) htmlNodes[j].innerHTML = hval;
        }
        var attrNodes = document.querySelectorAll('[data-i18n-attr]');
        for (var k = 0; k < attrNodes.length; k++) {
            var spec = attrNodes[k].getAttribute('data-i18n-attr');
            var pairs = spec.split(';');
            for (var p = 0; p < pairs.length; p++) {
                var pair = pairs[p].split(':');
                if (pair.length === 2) {
                    var av = t(lang, pair[1]);
                    if (av !== null) attrNodes[k].setAttribute(pair[0], av);
                }
            }
        }
        document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : lang);
        updateSwitcher(lang);
        updateBadges(lang);
        // Anything outside the dictionary that depends on the rendered
        // language listens for this — the Discord link is shown to English
        // readers only, and must re-decide on every switch, not just at load.
        try {
            document.dispatchEvent(new CustomEvent('gogba:langchange', { detail: { lang: lang } }));
        } catch (e) {}
    }

    function updateSwitcher(lang) {
        var sel = document.querySelector('.lang-switch');
        if (sel && sel.value !== lang) sel.value = lang;
    }

    // Store-badge sources depend on language only. The site is on a light
    // ground, so the App Store lockup is always the black one; Google Play ships
    // a single color version for either ground. App screenshots on the home
    // page follow the same rule, from images/shots/<lang>/.
    function updateBadges(lang) {
        var L = SUPPORTED.indexOf(lang) > -1 ? lang : resolveLang();
        var appstore = document.querySelectorAll('[data-badge="appstore"]');
        for (var a = 0; a < appstore.length; a++) {
            appstore[a].setAttribute('src', 'images/app_store_' + L + '_blk.svg');
        }
        var googleplay = document.querySelectorAll('[data-badge="googleplay"]');
        for (var g = 0; g < googleplay.length; g++) {
            googleplay[g].setAttribute('src', 'images/play_store_' + L + '.svg');
        }
        var shots = document.querySelectorAll('[data-shot]');
        for (var i = 0; i < shots.length; i++) {
            shots[i].setAttribute('src', 'images/shots/' + L + '/' + shots[i].getAttribute('data-shot') + '.webp');
        }
    }

    var requested = null;

    function setLang(lang) {
        if (pageLangs().indexOf(lang) === -1) return;
        requested = lang;
        load(lang).then(function () {
            // A later choice may have finished loading first.
            if (requested !== lang) return;
            try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
            render(lang);
        }, function () {
            if (requested === lang) updateSwitcher(document.documentElement.lang);
        });
    }

    function initI18n() {
        var lang = resolveLang();
        requested = lang;
        // Badges and language-only sections need no dictionary; until it
        // arrives, or if it never does, the text in the HTML stands.
        render(lang);
        load(lang).then(function () {
            if (requested === lang) render(lang);
        }, function () {});
        var sel = document.querySelector('.lang-switch');
        if (sel) {
            sel.addEventListener('change', function () { setLang(sel.value); });
        }
    }

    load(resolveLang()).catch(function () {});

    // t() is for strings a page builds at runtime — premium.html's payment
    // status messages have no element to carry data-i18n.
    window.GoGBAI18n = {
        init: initI18n, setLang: setLang, resolve: resolveLang,
        updateBadges: updateBadges, SUPPORTED: SUPPORTED,
        current: resolveLang,
        t: function (key) { return t(resolveLang(), key); }
    };
})();
