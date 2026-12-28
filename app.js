/* Khoui — logique de l'application (v0.4.3) */
(function () {
  'use strict';

  var STORAGE_KEY = 'nimbaLangueV1';
  var APP_VERSION = '0.4.3';
  var CONTENT = window.NIMBA_CONTENT;
  var LANGUAGES = CONTENT.languages;
  var THEMES = CONTENT.themes;
  var LANG_KEYS = Object.keys(LANGUAGES);
  var THEME_IDS = THEMES.map(function (t) { return t.id; });

  function themeById(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return null;
  }
  function lessonPhrases(langKey, themeId) {
    return (LANGUAGES[langKey] && LANGUAGES[langKey].lessons && LANGUAGES[langKey].lessons[themeId]) || [];
  }
  function noteFor(lang, theme, item) {
    return item.note || (lang.tips && lang.tips[theme.id]) || theme.tip || '';
  }

  function blankProgress() { return { completed: {}, xp: 0, streak: 0, lastStudy: null }; }
  function defaultState() {
    var progress = {};
    LANG_KEYS.forEach(function (key) { progress[key] = blankProgress(); });
    return { onboarded: false, lang: 'soussou', currentTheme: 'salutations', progress: progress };
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var base = defaultState();
      base.onboarded = !!parsed.onboarded;
      base.lang = LANGUAGES[parsed.lang] ? parsed.lang : 'soussou';
      if (parsed.currentTheme && themeById(parsed.currentTheme)) base.currentTheme = parsed.currentTheme;
      LANG_KEYS.forEach(function (lang) {
        if (parsed.progress && parsed.progress[lang]) {
          var p = parsed.progress[lang];
          base.progress[lang] = { completed: p.completed || {}, xp: Number(p.xp) || 0, streak: Number(p.streak) || 0, lastStudy: p.lastStudy || null };
        }
      });
      return base;
    } catch (err) { return defaultState(); }
  }

  var state = loadState();
  var view = 'home';
  var chosenLang = state.lang || 'soussou';
  var currentThemeId = themeById(state.currentTheme) ? state.currentTheme : THEMES[0].id;
  var lessonSession = null;
  var quizSession = null;
  var reviewState = { index: 0, revealed: false };
  var deferredInstallPrompt = null;
  var swReady = false;
  var toastTimer = null;
  var app = document.getElementById('app');

  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) {} }
  function currentLang() { return LANGUAGES[state.lang]; }
  function currentTheme() { return themeById(currentThemeId) || THEMES[0]; }
  function progress(lang) {
    var key = lang || state.lang;
    if (!state.progress[key]) state.progress[key] = blankProgress();
    return state.progress[key];
  }
  function completionCount(lang) {
    var p = progress(lang);
    return THEME_IDS.filter(function (id) { return !!p.completed[id]; }).length;
  }
  function dateKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function isYesterday(value) {
    if (!value) return false;
    var y = new Date(); y.setDate(y.getDate() - 1); return value === dateKey(y);
  }
  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; }
    return arr;
  }
  function greeting() { var h = new Date().getHours(); if (h < 12) return 'Bonjour'; if (h < 18) return 'Bon après-midi'; return 'Bonsoir'; }
  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }
  function offlineText() { if (swReady) return 'Hors ligne prêt'; return navigator.onLine ? 'En ligne' : 'Hors ligne'; }
  function updateOfflineChip() {
    var chip = document.getElementById('offlineChip'); if (!chip) return;
    chip.classList.toggle('off', !swReady && !navigator.onLine);
    chip.innerHTML = '<span class="dot"></span>' + offlineText();
  }
  function topbar() {
    return '<header class="topbar">' +
      '<img class="logo" src="icon.svg" alt="">' +
      '<div class="wordmark"><strong>Khoui</strong><span>Guinée</span></div>' +
      '<div class="topbar-actions">' +
      (deferredInstallPrompt ? '<button class="install-mini" data-action="install">Installer</button>' : '') +
      '<div class="offline-chip' + ((!swReady && !navigator.onLine) ? ' off' : '') + '" id="offlineChip"><span class="dot"></span>' + offlineText() + '</div>' +
      '</div></header>';
  }
  function bottomNav() {
    function item(id, icon, label) {
      return '<button class="nav-button' + (view === id ? ' active' : '') + '" data-action="nav-' + id + '"><span class="nav-ico">' + icon + '</span><span>' + label + '</span></button>';
    }
    return '<nav class="bottom-nav" aria-label="Navigation principale">' + item('home', '🏠', 'Accueil') + item('review', '🎴', 'Réviser') + item('profile', '👤', 'Moi') + '</nav>';
  }

  function sentenceName(l) { var n = l.name; return n.charAt(0).toLowerCase() + n.slice(1); }
  function languageListText() {
    var names = LANG_KEYS.map(function (k) { return sentenceName(LANGUAGES[k]); });
    return names.slice(0, -1).join(', ') + ' et ' + names[names.length - 1];
  }
  function renderOnboarding() {
    var opts = LANG_KEYS.map(function (key) {
      var l = LANGUAGES[key]; var selected = chosenLang === key;
      return '<button class="onboard-option' + (selected ? ' selected' : '') + '" data-action="choose-onboard" data-lang="' + key + '">' +
        '<span class="flag-dot" style="background:' + l.soft + ';color:' + l.color + '">' + l.initial + '</span>' +
        '<span><strong>' + l.name + '</strong><small>' + l.region + '</small></span>' +
        '<span class="check">' + (selected ? '✓' : '') + '</span></button>';
    }).join('');
    return '<section class="onboarding">' +
      '<div class="brand-hero">' +
        '<img src="icon.svg" alt="Logo Khoui">' +
        '<p class="brand-kicker">Langues nationales de Guinée</p>' +
        '<h1>Khoui</h1>' +
        '<p>Apprends à saluer, comprendre et répondre en ' + languageListText() + '. Cinq minutes par jour, même sans réseau.</p>' +
      '</div><div><div class="onboarding-panel">' +
          '<h2>Choisis ta première langue</h2>' +
          '<p class="muted">Tu pourras changer à tout moment.</p>' +
          '<div class="onboard-options">' + opts + '</div>' +
          '<button class="primary-button full" data-action="finish-onboarding">Commencer avec ' + LANGUAGES[chosenLang].name + '</button>' +
          '<p class="onboarding-note">Aucun compte. La progression reste sur cet appareil.</p>' +
        '</div><p class="onboarding-foot">Version pilote ' + APP_VERSION + '</p></div></section>';
  }
  function languagePills() {
    return LANG_KEYS.map(function (key) {
      var l = LANGUAGES[key];
      return '<button class="lang-pill' + (state.lang === key ? ' active' : '') + '" data-action="set-lang" data-lang="' + key + '"><span class="lg-dot" style="background:' + l.color + '"></span>' + l.short + '</button>';
    }).join('');
  }
  function pathList() {
    var p = progress();
    return THEMES.map(function (theme, index) {
      var done = !!p.completed[theme.id];
      var stateLabel = done ? 'Terminé' : 'Commencer';
      return '<button class="path-card' + (theme.id === currentThemeId ? ' active' : '') + '" data-action="open-theme" data-theme="' + theme.id + '">' +
        '<span class="path-icon">' + theme.icon + '</span>' +
        '<span class="path-copy"><strong>' + (index + 1) + '. ' + theme.title + '</strong><small>' + theme.subtitle + '</small></span>' +
        '<span class="path-state open">' + stateLabel + '</span></button>';
    }).join('');
  }
  function renderHome() {
    var l = currentLang(); var p = progress(); var theme = currentTheme(); var phrases = lessonPhrases(state.lang, theme.id); var first = phrases[0];
    var done = !!p.completed[theme.id]; var pct = done ? 100 : 0; var completedCount = completionCount(); var streakText = p.streak > 0 ? p.streak + ' j' : '0 j';
    var themeNumber = THEME_IDS.indexOf(theme.id) + 1;
    return '<div class="screen">' +
      '<div class="home-head"><div><h2>' + greeting() + ', prêt ?</h2><p>Une petite leçon, puis tu repars avec une nouvelle phrase.</p></div><div class="streak-badge">🔥 ' + streakText + '</div></div>' +
      '<section class="hero"><p class="lang-label">J’apprends</p><div class="lang-switch">' + languagePills() + '</div>' +
        '<div class="hero-lesson"><p class="eyebrow">Leçon ' + themeNumber + ' • ' + theme.title + '</p>' +
          '<p class="hero-phrase">' + first.local + '</p><p class="hero-fr">' + first.fr + '</p>' +
          '<div class="hero-bottom"><div style="flex:1"><p class="hero-meta">5 min • ' + phrases.length + ' expressions • Jeu inclus</p>' +
            '<button class="primary-button full" data-action="start-lesson">' + (done ? 'Revoir la leçon' : 'Commencer') + ' →</button></div>' +
            '<div class="ring" style="--p:' + pct + '"><div class="ring-inner"><strong>' + pct + '%</strong><span>leçon</span></div></div></div></div></section>' +
      '<div class="stats-grid"><div class="stat-card"><div class="stat-icon">🔥</div><strong>' + streakText + '</strong><span>Série</span></div>' +
        '<div class="stat-card"><div class="stat-icon">⭐</div><strong>' + p.xp + '</strong><span>Points XP</span></div>' +
        '<div class="stat-card"><div class="stat-icon">📘</div><strong>' + completedCount + ' / ' + THEMES.length + '</strong><span>Leçons</span></div></div>' +
      '<div class="section-head"><h3>Ton parcours</h3><span>' + LANG_KEYS.length + ' langues • ' + THEMES.length + ' thèmes</span></div>' +
      '<div class="path-list">' + pathList() + '</div>' +
      '<div class="info-strip"><span class="info-ico">🧪</span><div><strong>Version pilote.</strong> Les expressions sont des propositions de travail à relire et à enregistrer avec des locuteurs natifs avant diffusion élargie. Les formes kpelle doivent être validées en Guinée forestière.</div></div></div>';
  }

  function startLesson(themeId) {
    var id = themeById(themeId) ? themeId : currentThemeId;
    if (!lessonPhrases(state.lang, id).length) id = THEMES[0].id;
    currentThemeId = id; state.currentTheme = id; saveState();
    lessonSession = { lang: state.lang, themeId: id, index: 0 };
    view = 'lesson'; render(); window.scrollTo(0, 0);
  }
  function renderLesson() {
    if (!lessonSession) { startLesson(currentThemeId); return ''; }
    var l = LANGUAGES[lessonSession.lang]; var theme = themeById(lessonSession.themeId) || THEMES[0]; var phrases = lessonPhrases(lessonSession.lang, theme.id);
    var i = lessonSession.index; var item = phrases[i]; var pct = Math.round(((i + 1) / phrases.length) * 100); var themeNumber = THEME_IDS.indexOf(theme.id) + 1;
    return '<div class="screen"><div class="lesson-top">' +
        '<button class="back-btn" data-action="back-home" aria-label="Retour">←</button>' +
        '<div class="lesson-title"><strong>' + theme.title + '</strong><span>Leçon ' + themeNumber + ' • ' + (i + 1) + ' sur ' + phrases.length + '</span></div>' +
        '<span class="lang-tag" style="background:' + l.soft + ';color:' + l.color + '">' + l.name + '</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<article class="phrase-card"><span class="card-count">Expression ' + (i + 1) + ' / ' + phrases.length + '</span>' +
        '<h2 class="phrase-local">' + item.local + '</h2><p class="phrase-fr">' + item.fr + '</p>' +
        '<div class="note-box"><span class="tip-emoji">💡</span><span>' + noteFor(l, theme, item) + '</span></div>' +
        '<p class="practice-hint">Dis la phrase à voix haute, puis compare avec la note.</p></article>' +
      '<div class="lesson-actions"><button class="secondary-button" data-action="prev-phrase"' + (i === 0 ? ' disabled style="opacity:.45"' : '') + '>← Précédent</button>' +
        '<button class="primary-button" data-action="next-phrase">' + (i === phrases.length - 1 ? 'Passer au jeu' : 'Suivant') + ' →</button></div>' +
      '<p class="pilot-note">Pilote texte et jeux. Les voix natives seront intégrées après validation.</p></div>';
  }

  function startQuiz(langKey, themeId) {
    var key = langKey || state.lang; var tid = themeId || currentThemeId; var pool = lessonPhrases(key, tid);
    var selected = shuffle(pool).slice(0, 4);
    quizSession = { lang: key, themeId: tid, index: 0, questions: selected.map(function (phrase) {
      var wrong = shuffle(pool.filter(function (p) { return p.local !== phrase.local; })).slice(0, 2).map(function (p) { return p.local; });
      var opts = shuffle([phrase.local].concat(wrong));
      return { phrase: phrase, options: opts, selected: null, correct: opts.indexOf(phrase.local) };
    }) };
    view = 'quiz'; render(); window.scrollTo(0, 0);
  }
  function renderQuiz() {
    if (!quizSession) { startQuiz(); return ''; }
    var l = LANGUAGES[quizSession.lang]; var theme = themeById(quizSession.themeId) || THEMES[0]; var q = quizSession.questions[quizSession.index]; var total = quizSession.questions.length;
    var pct = Math.round(((quizSession.index + 1) / total) * 100); var answered = q.selected !== null; var letters = ['A', 'B', 'C'];
    var options = q.options.map(function (opt, idx) {
      var cls = 'option-btn'; if (answered) { if (idx === q.correct) cls += ' correct'; else if (idx === q.selected) cls += ' wrong'; }
      return '<button class="' + cls + '" data-action="answer" data-answer="' + idx + '"' + (answered ? ' disabled' : '') + '><span class="option-letter">' + letters[idx] + '</span><span>' + opt + '</span></button>';
    }).join('');
    var feedback = '';
    if (answered) {
      var ok = q.selected === q.correct;
      feedback = '<div class="feedback ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓ Bien ! Tu as reconnu la bonne expression.' : 'La bonne réponse est « ' + q.phrase.local + ' ».') + '</div>' +
        '<button class="primary-button full" style="margin-top:12px" data-action="next-question">' + (quizSession.index === total - 1 ? 'Voir mon résultat' : 'Question suivante') + ' →</button>';
    }
    return '<div class="screen"><div class="lesson-top">' +
        '<button class="back-btn" data-action="back-home" aria-label="Retour">←</button>' +
        '<div class="lesson-title"><strong>Jeu de reconnaissance</strong><span>Question ' + (quizSession.index + 1) + ' sur ' + total + '</span></div>' +
        '<span class="lang-tag" style="background:' + l.soft + ';color:' + l.color + '">' + l.name + '</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<p class="quiz-question">Choisis la traduction</p>' +
      '<h2 class="quiz-prompt">« ' + q.phrase.fr + ' »<span class="quote">Comment le dire en ' + sentenceName(l) + ' ?</span></h2>' +
      '<div class="options">' + options + '</div>' + feedback + '</div>';
  }
  function finishQuiz() {
    var total = quizSession.questions.length; var score = quizSession.questions.filter(function (q) { return q.selected === q.correct; }).length; var passed = score >= 3;
    var p = progress(quizSession.lang); var themeId = quizSession.themeId; var first = passed && !p.completed[themeId]; var gained = 0;
    if (passed) {
      p.completed[themeId] = true; gained = first ? 30 : 10; p.xp += gained; var today = dateKey();
      if (p.lastStudy !== today) { if (isYesterday(p.lastStudy)) p.streak += 1; else p.streak = 1; p.lastStudy = today; }
    }
    saveState(); quizSession.result = { score: score, total: total, passed: passed, gained: gained, first: first };
    view = 'result'; render(); window.scrollTo(0, 0);
  }
  function renderResult() {
    if (!quizSession || !quizSession.result) { view = 'home'; return renderHome(); }
    var r = quizSession.result; var l = LANGUAGES[quizSession.lang]; var p = progress(quizSession.lang); var theme = themeById(quizSession.themeId) || THEMES[0];
    var idx = THEME_IDS.indexOf(theme.id); var next = THEMES[idx + 1] || null;
    var badge = r.passed ? '<div class="result-badge">✓</div>' : '<div class="result-badge" style="background:linear-gradient(145deg,#F59E0B,#B45309);box-shadow:0 16px 38px rgba(245,158,11,.3)">↻</div>';
    var actions = '';
    if (r.passed) {
      if (next) actions += '<button class="primary-button full" data-action="next-theme">Leçon suivante : ' + next.title + ' →</button><button class="secondary-button" data-action="continue-home">Retour à l’accueil</button><button class="secondary-button" data-action="retry-quiz">Refaire le jeu</button>';
      else actions += '<button class="primary-button full" data-action="continue-home">Retour à l’accueil →</button><button class="secondary-button" data-action="retry-quiz">Refaire le jeu</button>';
    } else actions += '<button class="primary-button full" data-action="retry-quiz">Réessayer le jeu →</button><button class="secondary-button" data-action="review-lesson">Revoir les expressions</button>';
    return '<div class="screen"><div class="result-wrap">' + badge +
      '<h2>' + (r.passed ? (r.first ? 'Leçon terminée !' : 'Toujours au top !') : 'Presque !') + '</h2>' +
      '<p>' + (r.passed ? 'Tu connais maintenant les bases de « ' + theme.title.toLowerCase() + ' » en ' + sentenceName(l) + '.' : 'Il faut 3 bonnes réponses sur 4 pour valider la leçon.') + '</p>' +
      '<div class="result-card"><div class="result-stat"><strong>' + r.score + ' / ' + r.total + '</strong><span>Bonnes réponses</span></div>' +
        '<div class="result-stat"><strong>' + (r.gained ? '+' + r.gained : '0') + '</strong><span>Points XP</span></div>' +
        '<div class="result-stat"><strong>' + p.streak + ' j</strong><span>Série</span></div></div>' +
      '<div class="result-actions">' + actions + '</div></div></div>';
  }

  function completedPhrases() {
    var l = currentLang(); var p = progress(); var arr = [];
    THEMES.forEach(function (theme) {
      if (p.completed[theme.id]) {
        lessonPhrases(state.lang, theme.id).forEach(function (item) { arr.push({ fr: item.fr, local: item.local, note: item.note, themeId: theme.id }); });
      }
    });
    return arr;
  }
  function goReview() { reviewState = { index: 0, revealed: false }; view = 'review'; render(); window.scrollTo(0, 0); }
  function renderReview() {
    var l = currentLang(); var deck = completedPhrases();
    if (!deck.length) {
      return '<div class="screen"><div class="profile-head"><h2>Réviser</h2><p>Les cartes apparaissent après ta première leçon.</p></div>' +
        '<div class="empty-state"><div class="big-emoji">🎴</div><h3>Rien à réviser pour le moment</h3><p>Termine une première leçon en ' + sentenceName(l) + ' pour débloquer tes cartes mémo.</p><button class="primary-button" data-action="start-lesson" data-theme="salutations">Ouvrir la leçon 1 →</button></div></div>';
    }
    var idx = reviewState.index % deck.length; var item = deck[idx]; var theme = themeById(item.themeId) || THEMES[0];
    return '<div class="screen"><div class="profile-head"><h2>Réviser</h2><p>Carte ' + (idx + 1) + ' sur ' + deck.length + ' • ' + l.name + '</p></div>' +
      '<article class="flashcard"><span class="small-label">' + (reviewState.revealed ? 'Réponse' : 'Que veut dire cette phrase ?') + '</span>' +
        '<h2 class="flash-local">' + item.local + '</h2>' + (reviewState.revealed ? '<p class="flash-fr">' + item.fr + '</p><p class="flash-note">' + noteFor(l, theme, item) + '</p>' : '') + '</article>' +
      '<div class="review-actions">' + (reviewState.revealed ? '<button class="secondary-button" data-action="prev-card">←</button><button class="primary-button" data-action="next-card">Carte suivante →</button>' : '<button class="primary-button full" data-action="reveal-card">Voir la réponse</button>') + '</div>' +
      '<p class="pilot-note">Astuce : cache d’abord la traduction et dis la phrase à voix haute.</p></div>';
  }
  function renderProfile() {
    var p = progress(); var l = currentLang();
    var langRows = LANG_KEYS.map(function (key) {
      var x = LANGUAGES[key];
      return '<button class="profile-lang-btn' + (state.lang === key ? ' active' : '') + '" data-action="set-lang" data-lang="' + key + '">' +
        '<span class="avatar" style="background:' + x.color + '">' + x.initial + '</span><span><strong>' + x.name + '</strong><small>' + x.region + '</small></span>' + (state.lang === key ? '<span class="current">Choisi</span>' : '') + '</button>';
    }).join('');
    return '<div class="screen"><div class="profile-head"><h2>Mon espace</h2><p>Tes progrès restent sur cet appareil, sans compte ni serveur.</p></div>' +
      '<div class="profile-card"><h3>Langue d’apprentissage</h3><div class="profile-lang">' + langRows + '</div></div>' +
      '<div class="profile-card"><h3>Progression en ' + l.name + '</h3><div class="result-card" style="box-shadow:none;border:0;padding:0;margin-bottom:4px">' +
        '<div class="result-stat"><strong>' + p.xp + '</strong><span>Points XP</span></div><div class="result-stat"><strong>' + p.streak + ' j</strong><span>Série</span></div>' +
        '<div class="result-stat"><strong>' + completionCount() + ' / ' + THEMES.length + '</strong><span>Leçons</span></div></div></div>' +
      '<div class="profile-card"><h3>Application</h3><div class="setting-row"><span>Mode hors ligne</span><strong>' + (swReady ? 'Prêt ✓' : 'Automatique') + '</strong></div>' +
        '<div class="setting-row"><span>Version</span><span class="version-chip">Pilote ' + APP_VERSION + '</span></div>' +
        '<div class="setting-row"><span>Installation</span><button class="text-button" data-action="install">Installer</button></div>' +
        '<p class="profile-note">Sur Android : Chrome → menu ⋮ → « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p></div>' +
      '<div class="profile-card"><h3>Contenus</h3><p class="profile-note" style="margin-top:0">Les huit thèmes sont ouverts en mode pilote. Les expressions sont des propositions de travail ; elles doivent être relues par des locuteurs natifs, avec leurs variantes régionales, avant une diffusion élargie. Les formes kpelle (guerzé) sont particulièrement à confirmer en Guinée forestière. Les voix natives ne sont pas encore enregistrées.</p>' +
        '<button class="danger-link" data-action="reset-progress">Réinitialiser ma progression</button></div>' +
      '<p class="pilot-note">Khoui • Décembre 2026</p></div>';
  }
  function render() {
    if (!state.onboarded) { app.innerHTML = renderOnboarding(); return; }
    var screen = '';
    if (view === 'lesson') screen = renderLesson();
    else if (view === 'quiz') screen = renderQuiz();
    else if (view === 'result') screen = renderResult();
    else if (view === 'review') screen = renderReview();
    else if (view === 'profile') screen = renderProfile();
    else screen = renderHome();
    var nav = (view === 'home' || view === 'review' || view === 'profile') ? bottomNav() : '';
    app.innerHTML = topbar() + screen + nav;
  }

  app.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-action]'); if (!btn || btn.disabled) return;
    var action = btn.getAttribute('data-action');
    if (action === 'choose-onboard') { chosenLang = btn.getAttribute('data-lang'); render(); }
    else if (action === 'finish-onboarding') { state.lang = chosenLang; state.onboarded = true; saveState(); view = 'home'; render(); }
    else if (action === 'set-lang') { state.lang = btn.getAttribute('data-lang'); reviewState = { index: 0, revealed: false }; saveState(); view = 'home'; render(); window.scrollTo(0, 0); }
    else if (action === 'start-lesson' || action === 'review-lesson') { startLesson(btn.getAttribute('data-theme') || currentThemeId); }
    else if (action === 'open-theme') { var target = btn.getAttribute('data-theme'); if (themeById(target)) startLesson(target); }
    else if (action === 'next-theme') {
      if (quizSession && quizSession.themeId) { var next = THEMES[THEME_IDS.indexOf(quizSession.themeId) + 1]; if (next) startLesson(next.id); }
    }
    else if (action === 'back-home' || action === 'continue-home') { view = 'home'; render(); window.scrollTo(0, 0); }
    else if (action === 'prev-phrase') { if (lessonSession && lessonSession.index > 0) { lessonSession.index--; render(); } }
    else if (action === 'next-phrase') {
      if (!lessonSession) return;
      if (lessonSession.index < lessonPhrases(lessonSession.lang, lessonSession.themeId).length - 1) { lessonSession.index++; render(); }
      else startQuiz(lessonSession.lang, lessonSession.themeId);
    }
    else if (action === 'answer') { if (!quizSession) return; var q = quizSession.questions[quizSession.index]; if (q.selected !== null) return; q.selected = Number(btn.getAttribute('data-answer')); render(); }
    else if (action === 'next-question') { if (!quizSession) return; if (quizSession.index < quizSession.questions.length - 1) { quizSession.index++; render(); } else finishQuiz(); }
    else if (action === 'retry-quiz') { if (quizSession) startQuiz(quizSession.lang, quizSession.themeId); else startQuiz(); }
    else if (action === 'nav-home') { view = 'home'; render(); window.scrollTo(0, 0); }
    else if (action === 'nav-review') { goReview(); }
    else if (action === 'nav-profile') { view = 'profile'; render(); window.scrollTo(0, 0); }
    else if (action === 'reveal-card') { reviewState.revealed = true; render(); }
    else if (action === 'next-card') { reviewState.index++; reviewState.revealed = false; render(); }
    else if (action === 'prev-card') { var len = completedPhrases().length; if (len) reviewState.index = (reviewState.index - 1 + len) % len; reviewState.revealed = false; render(); }
    else if (action === 'reset-progress') {
      if (window.confirm('Effacer la progression en ' + currentLang().name + ' sur cet appareil ?')) {
        state.progress[state.lang] = blankProgress(); saveState(); toast('Progression effacée pour ' + currentLang().name + '.'); render();
      }
    }
    else if (action === 'install') {
      if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); deferredInstallPrompt.userChoice.finally(function () { deferredInstallPrompt = null; render(); }); }
      else toast('Chrome : menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».');
    }
  });

  window.addEventListener('beforeinstallprompt', function (event) { event.preventDefault(); deferredInstallPrompt = event; render(); });
  window.addEventListener('appinstalled', function () { deferredInstallPrompt = null; toast('Khoui est installée sur cet appareil.'); render(); });
  window.addEventListener('online', updateOfflineChip);
  window.addEventListener('offline', updateOfflineChip);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) { if (reg && reg.update) reg.update(); return navigator.serviceWorker.ready; }).then(function () { swReady = true; updateOfflineChip(); }).catch(function () {});
  }
  render();
})();
