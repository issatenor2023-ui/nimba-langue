/* NIMBA LANGUE — logique de l'application pilote */
(function () {
  'use strict';

  var STORAGE_KEY = 'nimbaLangueV1';
  var APP_VERSION = '0.3.0';

  var LANGUAGES = {
    pular: {
      name: 'Pular', short: 'Pular', region: 'Fouta-Djalon', initial: 'P', color: '#B30F24', soft: '#FFE2E6',
      phrases: [
        { fr: 'Bonjour (le matin)', local: 'Jam waali', note: 'On souhaite que la nuit ait été paisible. La réponse courante est « Jam tan ».' },
        { fr: 'Bonsoir', local: 'Jam hiiri', note: 'Salutation du soir ; on prend ensuite des nouvelles de la personne.' },
        { fr: 'Comment vas-tu ?', local: 'Tanaa alaa ?', note: 'Formule guinéenne du Fouta-Djalon. On entend aussi « No mbaɗ-ɗaa ? » selon les lieux.' },
        { fr: 'Je vais bien', local: 'Jam tun', note: 'Littéralement : « la paix seulement ».' },
        { fr: 'Merci', local: 'A jaaraama', note: 'Très courant aussi comme salut ou pour prendre congé.' },
        { fr: 'Au revoir', local: 'En saa’i', note: 'Se dit en partant ; « A jaaraama » accompagne souvent l’adieu.' }
      ]
    },
    malinke: {
      name: 'Malinké', short: 'Malinké', region: 'Haute-Guinée', initial: 'M', color: '#966300', soft: '#FFF1BF',
      phrases: [
        { fr: 'Bonjour (le matin)', local: 'I ni sɔgɔma', note: 'Salutation du matin, à une personne. Les formes varient selon la région.' },
        { fr: 'Bonsoir', local: 'I ni wula', note: 'Salutation de fin de journée.' },
        { fr: 'Comment vas-tu ?', local: 'I ka kɛnɛ ?', note: 'Question sur la santé ; on demande aussi des nouvelles de la famille.' },
        { fr: 'Je vais bien', local: 'N ka kɛnɛ', note: 'Réponse simple et fréquente.' },
        { fr: 'Merci', local: 'I ni ce', note: 'Merci à une personne ; on renforce avec « I ni ce kosɛbɛ ».' },
        { fr: 'Au revoir', local: 'K’an bɛ', note: 'Formule pour se séparer ; d’autres variantes existent.' }
      ]
    },
    soussou: {
      name: 'Soussou', short: 'Soussou', region: 'Conakry & côte', initial: 'S', color: '#00734F', soft: '#DDF5E8',
      phrases: [
        { fr: 'Bonjour (le matin)', local: 'I kéna', note: 'Aussi écrit « I kena ». À un groupe, on dit parfois « Wo kéna ».' },
        { fr: 'Bonsoir', local: 'I nou maré', note: 'Salutation du soir.' },
        { fr: 'Comment vas-tu ?', local: 'Tana mou khi ?', note: 'Question courante sur le sommeil et la santé.' },
        { fr: 'Je vais bien', local: 'Tana yo mou khi', note: 'Réponse à la salutation du matin.' },
        { fr: 'Merci', local: 'I nou wali', note: 'Merci ; plusieurs graphies existent selon les auteurs.' },
        { fr: 'Au revoir', local: 'Woun diéségué', note: 'Graphie française d’usage ; l’orthographe reste à harmoniser avec les enseignants.' }
      ]
    }
  };

  var THEMES = [
    { id: 'salutations', icon: '👋', title: 'Salutations et politesse', subtitle: '6 expressions • 5 min', open: true },
    { id: 'famille', icon: '👨‍👩‍👧', title: 'Famille et liens', subtitle: 'Se présenter, parler des siens', open: false },
    { id: 'nombres', icon: '🔢', title: 'Nombres, temps et argent', subtitle: 'Compter, l’heure, les prix', open: false },
    { id: 'marche', icon: '🧺', title: 'Marché et achats', subtitle: 'Demander, comparer, payer', open: false },
    { id: 'transport', icon: '🛣️', title: 'Transport et directions', subtitle: 'Taxi, route, gauche et droite', open: false },
    { id: 'sante', icon: '🩺', title: 'Santé et urgences', subtitle: 'Expliquer un besoin simple', open: false },
    { id: 'repas', icon: '🍲', title: 'Repas et accueil', subtitle: 'Recevoir, offrir, remercier', open: false },
    { id: 'travail', icon: '💼', title: 'Travail et démarches', subtitle: 'Téléphone, rendez-vous, bureau', open: false }
  ];

  function blankProgress() {
    return { completed: {}, xp: 0, streak: 0, lastStudy: null };
  }

  function defaultState() {
    return {
      onboarded: false,
      lang: 'soussou',
      progress: { pular: blankProgress(), malinke: blankProgress(), soussou: blankProgress() }
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var base = defaultState();
      base.onboarded = !!parsed.onboarded;
      base.lang = LANGUAGES[parsed.lang] ? parsed.lang : 'soussou';
      ['pular', 'malinke', 'soussou'].forEach(function (lang) {
        if (parsed.progress && parsed.progress[lang]) {
          var p = parsed.progress[lang];
          base.progress[lang] = {
            completed: p.completed || {},
            xp: Number(p.xp) || 0,
            streak: Number(p.streak) || 0,
            lastStudy: p.lastStudy || null
          };
        }
      });
      return base;
    } catch (err) {
      return defaultState();
    }
  }

  var state = loadState();
  var view = 'home';
  var chosenLang = state.lang || 'soussou';
  var lessonSession = null;
  var quizSession = null;
  var reviewState = { index: 0, revealed: false };
  var deferredInstallPrompt = null;
  var swReady = false;
  var toastTimer = null;

  var app = document.getElementById('app');

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) {}
  }

  function currentLang() { return LANGUAGES[state.lang]; }
  function progress(lang) {
    var key = lang || state.lang;
    if (!state.progress[key]) state.progress[key] = blankProgress();
    return state.progress[key];
  }

  function dateKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function isYesterday(value) {
    if (!value) return false;
    var y = new Date();
    y.setDate(y.getDate() - 1);
    return value === dateKey(y);
  }

  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function offlineText() {
    if (swReady) return 'Hors ligne prêt';
    return navigator.onLine ? 'En ligne' : 'Hors ligne';
  }

  function updateOfflineChip() {
    var chip = document.getElementById('offlineChip');
    if (!chip) return;
    chip.classList.toggle('off', !swReady && !navigator.onLine);
    chip.innerHTML = '<span class="dot"></span>' + offlineText();
  }

  function topbar() {
    return '<header class="topbar">' +
      '<img class="logo" src="icon.svg" alt="">' +
      '<div class="wordmark"><strong>NIMBA LANGUE</strong><span>Guinée</span></div>' +
      '<div class="topbar-actions">' +
      (deferredInstallPrompt ? '<button class="install-mini" data-action="install">Installer</button>' : '') +
      '<div class="offline-chip' + ((!swReady && !navigator.onLine) ? ' off' : '') + '" id="offlineChip"><span class="dot"></span>' + offlineText() + '</div>' +
      '</div></header>';
  }

  function bottomNav() {
    function item(id, icon, label) {
      return '<button class="nav-button' + (view === id ? ' active' : '') + '" data-action="nav-' + id + '">' +
        '<span class="nav-ico">' + icon + '</span><span>' + label + '</span></button>';
    }
    return '<nav class="bottom-nav" aria-label="Navigation principale">' + item('home', '🏠', 'Accueil') + item('review', '🎴', 'Réviser') + item('profile', '👤', 'Moi') + '</nav>';
  }

  function renderOnboarding() {
    var opts = ['pular', 'malinke', 'soussou'].map(function (key) {
      var l = LANGUAGES[key];
      var selected = chosenLang === key;
      return '<button class="onboard-option' + (selected ? ' selected' : '') + '" data-action="choose-onboard" data-lang="' + key + '">' +
        '<span class="flag-dot" style="background:' + l.soft + ';color:' + l.color + '">' + l.initial + '</span>' +
        '<span><strong>' + l.name + '</strong><small>' + l.region + '</small></span>' +
        '<span class="check">' + (selected ? '✓' : '') + '</span></button>';
    }).join('');
    return '<section class="onboarding">' +
      '<div class="brand-hero">' +
        '<img src="icon.svg" alt="Logo NIMBA LANGUE">' +
        '<p class="brand-kicker">Langues nationales de Guinée</p>' +
        '<h1>NIMBA <span>LANGUE</span></h1>' +
        '<p>Apprends à saluer, comprendre et répondre en pular, malinké et soussou. Cinq minutes par jour, même sans réseau.</p>' +
      '</div>' +
      '<div>' +
        '<div class="onboarding-panel">' +
          '<h2>Choisis ta première langue</h2>' +
          '<p class="muted">Tu pourras changer à tout moment.</p>' +
          '<div class="onboard-options">' + opts + '</div>' +
          '<button class="primary-button full" data-action="finish-onboarding">Commencer avec ' + LANGUAGES[chosenLang].name + '</button>' +
          '<p class="onboarding-note">Aucun compte. La progression reste sur cet appareil.</p>' +
        '</div>' +
        '<p class="onboarding-foot">Version pilote ' + APP_VERSION + '</p>' +
      '</div>' +
    '</section>';
  }

  function languagePills() {
    return ['pular', 'malinke', 'soussou'].map(function (key) {
      var l = LANGUAGES[key];
      return '<button class="lang-pill' + (state.lang === key ? ' active' : '') + '" data-action="set-lang" data-lang="' + key + '">' +
        '<span class="lg-dot" style="background:' + l.color + '"></span>' + l.short + '</button>';
    }).join('');
  }

  function pathList() {
    var p = progress();
    return THEMES.map(function (theme, index) {
      var done = theme.id === 'salutations' && p.completed.salutations;
      var stateLabel = theme.open ? (done ? 'Terminé' : 'Commencer') : 'Bientôt';
      var stateClass = theme.open ? 'open' : 'soon';
      return '<button class="path-card' + (theme.open ? ' active' : '') + '" data-action="open-theme" data-theme="' + theme.id + '">' +
        '<span class="path-icon">' + theme.icon + '</span>' +
        '<span class="path-copy"><strong>' + (index + 1) + '. ' + theme.title + '</strong><small>' + theme.subtitle + '</small></span>' +
        '<span class="path-state ' + stateClass + '">' + stateLabel + '</span></button>';
    }).join('');
  }

  function renderHome() {
    var l = currentLang();
    var p = progress();
    var first = l.phrases[0];
    var done = !!p.completed.salutations;
    var pct = done ? 100 : 0;
    var completedCount = Object.keys(p.completed).length;
    var streakText = p.streak > 0 ? p.streak + ' j' : '0 j';
    return '<div class="screen">' +
      '<div class="home-head"><div><h2>' + greeting() + ', prêt ?</h2><p>Une petite leçon, puis tu repars avec une nouvelle phrase.</p></div>' +
      '<div class="streak-badge">🔥 ' + streakText + '</div></div>' +
      '<section class="hero">' +
        '<p class="lang-label">J’apprends</p>' +
        '<div class="lang-switch">' + languagePills() + '</div>' +
        '<div class="hero-lesson">' +
          '<p class="eyebrow">Leçon 1 • Salutations</p>' +
          '<p class="hero-phrase">' + first.local + '</p>' +
          '<p class="hero-fr">' + first.fr + '</p>' +
          '<div class="hero-bottom">' +
            '<div style="flex:1"><p class="hero-meta">5 min • 6 expressions • Jeu inclus</p>' +
            '<button class="primary-button full" data-action="start-lesson">' + (done ? 'Revoir la leçon' : 'Commencer') + ' →</button></div>' +
            '<div class="ring" style="--p:' + pct + '"><div class="ring-inner"><strong>' + pct + '%</strong><span>leçon</span></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<div class="stats-grid">' +
        '<div class="stat-card"><div class="stat-icon">🔥</div><strong>' + streakText + '</strong><span>Série</span></div>' +
        '<div class="stat-card"><div class="stat-icon">⭐</div><strong>' + p.xp + '</strong><span>Points XP</span></div>' +
        '<div class="stat-card"><div class="stat-icon">📘</div><strong>' + completedCount + ' / 8</strong><span>Leçons</span></div>' +
      '</div>' +
      '<div class="section-head"><h3>Ton parcours</h3><span>3 langues • 8 thèmes</span></div>' +
      '<div class="path-list">' + pathList() + '</div>' +
      '<div class="info-strip"><span class="info-ico">🧪</span><div><strong>Version pilote.</strong> Les six expressions de chaque langue sont à relire et à enregistrer avec des locuteurs natifs avant diffusion élargie.</div></div>' +
    '</div>';
  }

  function startLesson() {
    lessonSession = { lang: state.lang, index: 0 };
    view = 'lesson';
    render();
    window.scrollTo(0, 0);
  }

  function renderLesson() {
    if (!lessonSession) { startLesson(); return ''; }
    var l = LANGUAGES[lessonSession.lang];
    var i = lessonSession.index;
    var item = l.phrases[i];
    var pct = Math.round(((i + 1) / l.phrases.length) * 100);
    return '<div class="screen">' +
      '<div class="lesson-top">' +
        '<button class="back-btn" data-action="back-home" aria-label="Retour">←</button>' +
        '<div class="lesson-title"><strong>Salutations et politesse</strong><span>Leçon 1 • ' + (i + 1) + ' sur ' + l.phrases.length + '</span></div>' +
        '<span class="lang-tag" style="background:' + l.soft + ';color:' + l.color + '">' + l.name + '</span>' +
      '</div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<article class="phrase-card">' +
        '<span class="card-count">Expression ' + (i + 1) + ' / ' + l.phrases.length + '</span>' +
        '<h2 class="phrase-local">' + item.local + '</h2>' +
        '<p class="phrase-fr">' + item.fr + '</p>' +
        '<div class="note-box"><span class="tip-emoji">💡</span><span>' + item.note + '</span></div>' +
        '<p class="practice-hint">Dis la phrase à voix haute, puis compare avec la note.</p>' +
      '</article>' +
      '<div class="lesson-actions">' +
        '<button class="secondary-button" data-action="prev-phrase"' + (i === 0 ? ' disabled style="opacity:.45"' : '') + '>← Précédent</button>' +
        '<button class="primary-button" data-action="next-phrase">' + (i === l.phrases.length - 1 ? 'Passer au jeu' : 'Suivant') + ' →</button>' +
      '</div>' +
      '<p class="pilot-note">Pilote texte et jeux. Les voix natives seront intégrées après validation.</p>' +
    '</div>';
  }

  function startQuiz() {
    var l = currentLang();
    var selected = shuffle(l.phrases).slice(0, 4);
    quizSession = {
      lang: state.lang,
      index: 0,
      questions: selected.map(function (phrase) {
        var wrong = shuffle(l.phrases.filter(function (p) { return p.local !== phrase.local; })).slice(0, 2).map(function (p) { return p.local; });
        var opts = shuffle([phrase.local].concat(wrong));
        return { phrase: phrase, options: opts, selected: null, correct: opts.indexOf(phrase.local) };
      })
    };
    view = 'quiz';
    render();
    window.scrollTo(0, 0);
  }

  function renderQuiz() {
    if (!quizSession) { startQuiz(); return ''; }
    var l = LANGUAGES[quizSession.lang];
    var q = quizSession.questions[quizSession.index];
    var total = quizSession.questions.length;
    var pct = Math.round(((quizSession.index + 1) / total) * 100);
    var answered = q.selected !== null;
    var letters = ['A', 'B', 'C'];
    var options = q.options.map(function (opt, idx) {
      var cls = 'option-btn';
      if (answered) {
        if (idx === q.correct) cls += ' correct';
        else if (idx === q.selected) cls += ' wrong';
      }
      return '<button class="' + cls + '" data-action="answer" data-answer="' + idx + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="option-letter">' + letters[idx] + '</span><span>' + opt + '</span></button>';
    }).join('');
    var feedback = '';
    if (answered) {
      var ok = q.selected === q.correct;
      feedback = '<div class="feedback ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓ Bien ! Tu as reconnu la bonne expression.' : 'La bonne réponse est « ' + q.phrase.local + ' ».') + '</div>' +
        '<button class="primary-button full" style="margin-top:12px" data-action="next-question">' + (quizSession.index === total - 1 ? 'Voir mon résultat' : 'Question suivante') + ' →</button>';
    }
    return '<div class="screen">' +
      '<div class="lesson-top">' +
        '<button class="back-btn" data-action="back-home" aria-label="Retour">←</button>' +
        '<div class="lesson-title"><strong>Jeu de reconnaissance</strong><span>Question ' + (quizSession.index + 1) + ' sur ' + total + '</span></div>' +
        '<span class="lang-tag" style="background:' + l.soft + ';color:' + l.color + '">' + l.name + '</span>' +
      '</div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<p class="quiz-question">Choisis la traduction</p>' +
      '<h2 class="quiz-prompt">« ' + q.phrase.fr + ' »<span class="quote">Comment le dire en ' + l.name.toLowerCase() + ' ?</span></h2>' +
      '<div class="options">' + options + '</div>' + feedback +
    '</div>';
  }

  function finishQuiz() {
    var total = quizSession.questions.length;
    var score = quizSession.questions.filter(function (q) { return q.selected === q.correct; }).length;
    var passed = score >= 3;
    var p = progress(quizSession.lang);
    var first = passed && !p.completed.salutations;
    var gained = 0;
    if (passed) {
      p.completed.salutations = true;
      gained = first ? 30 : 10;
      p.xp += gained;
      var today = dateKey();
      if (p.lastStudy !== today) {
        if (isYesterday(p.lastStudy)) p.streak += 1;
        else p.streak = 1;
        p.lastStudy = today;
      }
    }
    saveState();
    quizSession.result = { score: score, total: total, passed: passed, gained: gained, first: first };
    view = 'result';
    render();
    window.scrollTo(0, 0);
  }

  function renderResult() {
    if (!quizSession || !quizSession.result) { view = 'home'; return renderHome(); }
    var r = quizSession.result;
    var l = LANGUAGES[quizSession.lang];
    var p = progress(quizSession.lang);
    var badge = r.passed
      ? '<div class="result-badge">✓</div>'
      : '<div class="result-badge" style="background:linear-gradient(145deg,#F59E0B,#B45309);box-shadow:0 16px 38px rgba(245,158,11,.3)">↻</div>';
    return '<div class="screen"><div class="result-wrap">' +
      badge +
      '<h2>' + (r.passed ? (r.first ? 'Leçon terminée !' : 'Toujours au top !') : 'Presque !') + '</h2>' +
      '<p>' + (r.passed ? 'Tu connais maintenant les bases pour saluer en ' + l.name.toLowerCase() + '.' : 'Il faut 3 bonnes réponses sur 4 pour valider la leçon.') + '</p>' +
      '<div class="result-card">' +
        '<div class="result-stat"><strong>' + r.score + ' / ' + r.total + '</strong><span>Bonnes réponses</span></div>' +
        '<div class="result-stat"><strong>' + (r.gained ? '+' + r.gained : '0') + '</strong><span>Points XP</span></div>' +
        '<div class="result-stat"><strong>' + p.streak + ' j</strong><span>Série</span></div>' +
      '</div>' +
      '<div class="result-actions">' +
        (r.passed
          ? '<button class="primary-button full" data-action="continue-home">Retour à l’accueil →</button><button class="secondary-button" data-action="retry-quiz">Refaire le jeu</button>'
          : '<button class="primary-button full" data-action="retry-quiz">Réessayer le jeu →</button><button class="secondary-button" data-action="review-lesson">Revoir les expressions</button>') +
      '</div>' +
    '</div></div>';
  }

  function goReview() {
    reviewState = { index: 0, revealed: false };
    view = 'review';
    render();
    window.scrollTo(0, 0);
  }

  function renderReview() {
    var l = currentLang();
    var p = progress();
    if (!p.completed.salutations) {
      return '<div class="screen">' +
        '<div class="profile-head"><h2>Réviser</h2><p>Les cartes apparaissent après ta première leçon.</p></div>' +
        '<div class="empty-state"><div class="big-emoji">🎴</div><h3>Rien à réviser pour le moment</h3><p>Termine les salutations en ' + l.name.toLowerCase() + ' pour débloquer tes cartes mémo.</p><button class="primary-button" data-action="start-lesson">Ouvrir la leçon 1 →</button></div>' +
      '</div>';
    }
    var idx = reviewState.index % l.phrases.length;
    var item = l.phrases[idx];
    return '<div class="screen">' +
      '<div class="profile-head"><h2>Réviser</h2><p>Carte ' + (idx + 1) + ' sur ' + l.phrases.length + ' • ' + l.name + '</p></div>' +
      '<article class="flashcard">' +
        '<span class="small-label">' + (reviewState.revealed ? 'Réponse' : 'Que veut dire cette phrase ?') + '</span>' +
        '<h2 class="flash-local">' + item.local + '</h2>' +
        (reviewState.revealed ? '<p class="flash-fr">' + item.fr + '</p><p class="flash-note">' + item.note + '</p>' : '') +
      '</article>' +
      '<div class="review-actions">' +
        (reviewState.revealed
          ? '<button class="secondary-button" data-action="prev-card">←</button><button class="primary-button" data-action="next-card">Carte suivante →</button>'
          : '<button class="primary-button full" data-action="reveal-card">Voir la réponse</button>') +
      '</div>' +
      '<p class="pilot-note">Astuce : cache d’abord la traduction et dis la phrase à voix haute.</p>' +
    '</div>';
  }

  function renderProfile() {
    var p = progress();
    var l = currentLang();
    var langRows = ['pular', 'malinke', 'soussou'].map(function (key) {
      var x = LANGUAGES[key];
      return '<button class="profile-lang-btn' + (state.lang === key ? ' active' : '') + '" data-action="set-lang" data-lang="' + key + '">' +
        '<span class="avatar" style="background:' + x.color + '">' + x.initial + '</span>' +
        '<span><strong>' + x.name + '</strong><small>' + x.region + '</small></span>' +
        (state.lang === key ? '<span class="current">Choisi</span>' : '') +
      '</button>';
    }).join('');
    return '<div class="screen">' +
      '<div class="profile-head"><h2>Mon espace</h2><p>Tes progrès restent sur cet appareil, sans compte ni serveur.</p></div>' +
      '<div class="profile-card">' +
        '<h3>Langue d’apprentissage</h3>' +
        '<div class="profile-lang">' + langRows + '</div>' +
      '</div>' +
      '<div class="profile-card">' +
        '<h3>Progression en ' + l.name + '</h3>' +
        '<div class="result-card" style="box-shadow:none;border:0;padding:0;margin-bottom:4px">' +
          '<div class="result-stat"><strong>' + p.xp + '</strong><span>Points XP</span></div>' +
          '<div class="result-stat"><strong>' + p.streak + ' j</strong><span>Série</span></div>' +
          '<div class="result-stat"><strong>' + Object.keys(p.completed).length + ' / 8</strong><span>Leçons</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="profile-card">' +
        '<h3>Application</h3>' +
        '<div class="setting-row"><span>Mode hors ligne</span><strong>' + (swReady ? 'Prêt ✓' : 'Automatique') + '</strong></div>' +
        '<div class="setting-row"><span>Version</span><span class="version-chip">Pilote ' + APP_VERSION + '</span></div>' +
        '<div class="setting-row"><span>Installation</span><button class="text-button" data-action="install">Installer</button></div>' +
        '<p class="profile-note">Sur Android : Chrome → menu ⋮ → « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>' +
      '</div>' +
      '<div class="profile-card">' +
        '<h3>Contenus</h3>' +
        '<p class="profile-note" style="margin-top:0">Les expressions proposées sont des formules courantes de travail. Elles doivent être relues par des locuteurs natifs, avec leurs variantes régionales, avant une diffusion élargie. Les voix natives ne sont pas encore enregistrées dans ce pilote.</p>' +
        '<button class="danger-link" data-action="reset-progress">Réinitialiser ma progression</button>' +
      '</div>' +
      '<p class="pilot-note">NIMBA LANGUE • Décembre 2026</p>' +
    '</div>';
  }

  function render() {
    if (!state.onboarded) {
      app.innerHTML = renderOnboarding();
      return;
    }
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
    var btn = event.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    var action = btn.getAttribute('data-action');

    if (action === 'choose-onboard') {
      chosenLang = btn.getAttribute('data-lang');
      render();
    } else if (action === 'finish-onboarding') {
      state.lang = chosenLang;
      state.onboarded = true;
      saveState();
      view = 'home';
      render();
    } else if (action === 'set-lang') {
      state.lang = btn.getAttribute('data-lang');
      reviewState = { index: 0, revealed: false };
      saveState();
      view = 'home';
      render();
      window.scrollTo(0, 0);
    } else if (action === 'start-lesson' || action === 'review-lesson') {
      startLesson();
    } else if (action === 'open-theme') {
      if (btn.getAttribute('data-theme') === 'salutations') startLesson();
      else toast('Cette leçon arrive dans la prochaine version.');
    } else if (action === 'back-home' || action === 'continue-home') {
      view = 'home';
      render();
      window.scrollTo(0, 0);
    } else if (action === 'prev-phrase') {
      if (lessonSession && lessonSession.index > 0) { lessonSession.index--; render(); }
    } else if (action === 'next-phrase') {
      if (!lessonSession) return;
      if (lessonSession.index < LANGUAGES[lessonSession.lang].phrases.length - 1) {
        lessonSession.index++;
        render();
      } else startQuiz();
    } else if (action === 'answer') {
      if (!quizSession) return;
      var q = quizSession.questions[quizSession.index];
      if (q.selected !== null) return;
      q.selected = Number(btn.getAttribute('data-answer'));
      render();
    } else if (action === 'next-question') {
      if (!quizSession) return;
      if (quizSession.index < quizSession.questions.length - 1) {
        quizSession.index++;
        render();
      } else finishQuiz();
    } else if (action === 'retry-quiz') {
      startQuiz();
    } else if (action === 'nav-home') {
      view = 'home'; render(); window.scrollTo(0, 0);
    } else if (action === 'nav-review') {
      goReview();
    } else if (action === 'nav-profile') {
      view = 'profile'; render(); window.scrollTo(0, 0);
    } else if (action === 'reveal-card') {
      reviewState.revealed = true; render();
    } else if (action === 'next-card') {
      reviewState.index++; reviewState.revealed = false; render();
    } else if (action === 'prev-card') {
      var len = currentLang().phrases.length;
      reviewState.index = (reviewState.index - 1 + len) % len; reviewState.revealed = false; render();
    } else if (action === 'reset-progress') {
      if (window.confirm('Effacer la progression en ' + currentLang().name + ' sur cet appareil ?')) {
        state.progress[state.lang] = blankProgress();
        saveState();
        toast('Progression effacée pour ' + currentLang().name + '.');
        render();
      }
    } else if (action === 'install') {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.finally(function () {
          deferredInstallPrompt = null;
          render();
        });
      } else {
        toast('Chrome : menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».');
      }
    }
  });

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    render();
  });

  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    toast('NIMBA LANGUE est installée sur cet appareil.');
    render();
  });

  window.addEventListener('online', updateOfflineChip);
  window.addEventListener('offline', updateOfflineChip);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
      if (reg && reg.update) reg.update();
      return navigator.serviceWorker.ready;
    }).then(function () {
      swReady = true;
      updateOfflineChip();
    }).catch(function () {});
  }

  render();
})();
