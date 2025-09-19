
/* —————– Helpers & Navigation —————– */
const el = (id) => document.getElementById(id);
const qs = (s, r = document) => r.querySelector(s);
const qsa = (s, r = document) => Array.from(r.querySelectorAll(s));

function bindEnter(input, handler, { clear = true } = {}) {
    if (!input) return;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            handler();
            if (clear) input.value = '';
        }
    });
}

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
}

function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(Math.floor(sec % 60)).padStart(2, '0');
    return `${m}:${s}`;
}

const Sections = ['home', 'game1', 'game2', 'game3', 'game4'];
function showSection(id) {
    stopAll();
    Sections.forEach(s => el(s).classList.add('hidden'));
    el(id).classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

qsa('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => showSection(btn.dataset.goto));
});

/* —————– Game 1: Turn-Based Words —————– */
const Game1Module = (() => {
    let playerCount = 0;
    let players = [];
    let scores = [];
    let cols = 7;
    let rows = 0;
    let phase = 'setup';
    let currentTurn = 0;
    let nextCellIndex = 0;
    let totalCells = 0;
    const cellData = [];
    const wordMap = new Map();
    const enteredSet = new Set();
    let timerId = null;
    let timeLeft = 300;

    const nameFields = el('g1-name-fields');
    const btn2 = el('g1-choose-2');
    const btn3 = el('g1-choose-3');
    const btn4 = el('g1-choose-4');
    const startBtn = el('g1-start');
    const resetBtn = el('g1-reset');
    const boardEl = el('g1-board');
    const phaseEl = el('g1-phase');
    const turnEl = el('g1-turn');
    const timerEl = el('g1-timer');
    const msgEl = el('g1-msg');
    const scoresEl = el('g1-scores');
    const inputEl = el('g1-input');
    const submitBtn = el('g1-submit');
    const endNowBtn = el('g1-end-now');
    const setupCard = el('g1-setup');
    const playCard = el('g1-play');

    function setupNameInputs(n) {
        playerCount = n;
        nameFields.innerHTML = '';
        cols = n === 2 ? 4 : 7; // 4x4 for 2 players, 7 columns otherwise
        for (let i = 1; i <= n; i++) {
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'input';
            inp.placeholder = `اسم اللاعب ${i}`;
            inp.id = `g1-name-${i}`;
            nameFields.appendChild(inp);
            bindEnter(inp, startGame);
        }
    }

    function startGame() {
        players = [];
        scores = [];
        const inputs = qsa('input', nameFields);
        if (inputs.length === 0) return;
        inputs.forEach((input, i) => {
            const val = (input.value || `لاعب ${i + 1}`).trim();
            players.push(val);
            scores.push(0);
        });
        rows = playerCount;
        totalCells = playerCount === 2 ? 16 : rows * cols; // 4x4 for 2 players

        phase = 'entry';
        currentTurn = 0;
        nextCellIndex = 0;
        cellData.length = 0;
        wordMap.clear();
        enteredSet.clear();
        stopTimer();
        msg('');
        boardEl.innerHTML = '';
        const displayCols = playerCount === 2 ? 4 : cols;
        const displayRows = playerCount === 2 ? 4 : rows;
        for (let r = 0; r < displayRows; r++) {
            const tr = document.createElement('tr');
            for (let c = 0; c < displayCols; c++) {
                const td = document.createElement('td');
                td.id = `g1cell-${r}-${c}`;
                td.textContent = '';
                tr.appendChild(td);
            }
            boardEl.appendChild(tr);
        }

        setupCard.classList.add('hidden');
        playCard.classList.remove('hidden');
        setPhase('entry');
        updateTurnText();
        renderScores();
        inputEl.placeholder = 'اكتب كلمة ثم Enter';
        inputEl.disabled = false;
        submitBtn.disabled = false;
        inputEl.focus();
    }

    function setPhase(p) {
        phase = p;
        phaseEl.textContent = (
            p === 'entry' ? 'إدخال الكلمات' :
            p === 'recall' ? 'مرحلة التذكّر (5 دقائق)' :
            p === 'end' ? 'انتهت اللعبة' : '—'
        );
        if (p === 'recall') {
            timerEl.hidden = false;
            startTimer();
            inputEl.placeholder = 'اكتب كلمة تتذكرها ثم Enter';
            msg('ابدأوا بالتذكّر! (+1 لكلمتك، +2 لكلمة لاعب آخر)');
        } else {
            timerEl.hidden = true;
        }
    }

    function handleSubmit() {
        const txt = inputEl.value.trim();
        if (!txt) return;
        if (phase === 'entry') submitEntry(txt);
        else if (phase === 'recall') submitGuess(txt);
        inputEl.value = '';
        inputEl.focus();
    }

    function submitEntry(word) {
        const key = word.toLowerCase();
        if (enteredSet.has(key)) {
            msg('⚠️ الكلمة مكررة. اختر كلمة مختلفة.', 'bad');
            return;
        }
        if (nextCellIndex >= totalCells) return;
        const r = Math.floor(nextCellIndex / (playerCount === 2 ? 4 : cols));
        const c = nextCellIndex % (playerCount === 2 ? 4 : cols);
        const ownerIndex = currentTurn;

        const td = el(`g1cell-${r}-${c}`);
        td.textContent = word;

        const idx = cellData.length;
        cellData.push({ r, c, word, ownerIndex, found: false });
        if (!wordMap.has(key)) wordMap.set(key, []);
        wordMap.get(key).push(idx);
        enteredSet.add(key);

        nextCellIndex++;
        currentTurn = (currentTurn + 1) % players.length;
        updateTurnTextEntry();

        if (nextCellIndex === totalCells) {
            setTimeout(() => {
                cellData.forEach(cell => {
                    el(`g1cell-${cell.r}-${cell.c}`).textContent = '❓';
                });
                currentTurn = 0;
                updateTurnText();
                setPhase('recall');
            }, 400);
        }
    }

    function submitGuess(guess) {
        const key = guess.toLowerCase();
        const list = wordMap.get(key);
        if (!list || list.length === 0) {
            msg('❌ الكلمة غير موجودة', 'bad');
            nextTurn();
            checkEnd();
            return;
        }
        const idx = list.pop();
        const cell = cellData[idx];
        if (cell.found) {
            msg('⚠️ هذه الكلمة كُشفت سابقًا', 'bad');
            nextTurn();
            checkEnd();
            return;
        }
        cell.found = true;
        el(`g1cell-${cell.r}-${cell.c}`).textContent = cell.word;

        if (cell.ownerIndex === currentTurn) {
            scores[currentTurn] += 1;
            msg(`👍 ${players[currentTurn]} كشف كلمته (+1)`, 'ok');
        } else {
            scores[currentTurn] += 2;
            msg(`🔥 ${players[currentTurn]} كشف كلمة ${players[cell.ownerIndex]} (+2)`, 'ok');
        }
        renderScores();
        nextTurn();
        checkEnd();
    }

    function nextTurn() {
        currentTurn = (currentTurn + 1) % players.length;
        updateTurnText();
    }

    function updateTurnTextEntry() {
        turnEl.textContent = `دور الإدخال: ${players[currentTurn]}`;
    }

    function updateTurnText() {
        if (phase === 'entry') updateTurnTextEntry();
        else if (phase === 'recall') turnEl.textContent = `دور التخمين: ${players[currentTurn]}`;
        else turnEl.textContent = '—';
    }

    function renderScores() {
        scoresEl.innerHTML = '';
        players.forEach((p, i) => {
            const d = document.createElement('div');
            d.className = 'score-card';
            d.innerHTML = `<b>${p}</b>${scores[i]} نقطة`;
            scoresEl.appendChild(d);
        });
    }

    function msg(t, kind = '') {
        msgEl.classList.remove('ok', 'bad');
        if (kind === 'ok') msgEl.classList.add('ok');
        if (kind === 'bad') msgEl.classList.add('bad');
        msgEl.textContent = t || '';
    }

    function startTimer() {
        stopTimer();
        timeLeft = 300;
        timerEl.textContent = formatTime(timeLeft);
        timerId = setInterval(() => {
            timeLeft--;
            timerEl.textContent = formatTime(timeLeft);
            if (timeLeft <= 0) {
                endGame();
            }
        }, 1000);
    }

    function stopTimer() {
        if (timerId) {
            clearInterval(timerId);
            timerId = null;
        }
    }

    function revealRemaining() {
        cellData.forEach(cell => {
            if (!cell.found) {
                el(`g1cell-${cell.r}-${cell.c}`).textContent = cell.word;
                cell.found = true;
            }
        });
    }

    function checkEnd() {
        const allFound = cellData.length > 0 && cellData.every(c => c.found);
        if (allFound) endGame();
    }

    function endGame() {
        stopTimer();
        revealRemaining();
        setPhase('end');
        const max = Math.max(...scores);
        const winners = players.filter((p, i) => scores[i] === max);
        msg(`🏁 انتهت اللعبة — الفائز: ${winners.join(' ، ')} | النتائج: ${players.map((p, i) => `${p} ${scores[i]}`).join(' • ')}`, 'ok');
        inputEl.disabled = true;
        submitBtn.disabled = true;
    }

    function resetAll() {
        stopTimer();
        boardEl.innerHTML = '';
        scoresEl.innerHTML = '';
        msg('');
        turnEl.textContent = '—';
        phaseEl.textContent = '—';
        inputEl.value = '';
        inputEl.disabled = false;
        submitBtn.disabled = false;
        setupCard.classList.remove('hidden');
        playCard.classList.add('hidden');
    }

    btn2.addEventListener('click', () => setupNameInputs(2));
    btn3.addEventListener('click', () => setupNameInputs(3));
    btn4.addEventListener('click', () => setupNameInputs(4));
    startBtn.addEventListener('click', startGame);
    resetBtn.addEventListener('click', resetAll);
    submitBtn.addEventListener('click', handleSubmit);
    bindEnter(inputEl, handleSubmit);
    endNowBtn.addEventListener('click', endGame);

    setupNameInputs(3);

    return { stop() { stopTimer(); }, resetAll };
})();

/* —————– Game 2: Categories & Points —————– */
const Game2Module = (() => {
    const categories = [
        { name: 'من هو النبي', values: [200, 200, 400, 400, 600, 600] },
        { name: 'حروف', values: [200, 200, 400, 400, 600, 600] },
        { name: 'السعودية', values: [200, 200, 400, 400, 600, 600] },
        { name: ' القران الكريم', values: [200, 200, 400, 400, 600, 600] },
        { name: 'ألغاز', values: [200, 200, 400, 400, 600, 600] },
        { name: 'خمن المشهور ', values: [200, 200, 200, 200, 200, 200] },
    ];
    const setup = el('g2-setup');
    const play = el('g2-play');
    const namesWrap = el('g2-name-fields');
    const startBtn = el('g2-start');
    const resetBtn = el('g2-reset');
    const board = el('g2-board');
    const timerEl = el('g2-timer');
    const pauseBtn = el('g2-pause');
    const resumeBtn = el('g2-resume');
    const radiosWrap = el('g2-players');
    const awardBtn = el('g2-award');
    const scoresEl = el('g2-scores');
    const finishMsg = el('g2-finish');

    let players = ['لاعب 1', 'لاعب 2', 'لاعب 3'];
    let scores = [0, 0, 0];
    let totalQuestions = categories.length * 6;
    let answeredCount = 0;
    let activeBtn = null;
    let activeValue = 0;
    let timer = { id: null, left: 30, running: false };

    function setupNames() {
        namesWrap.innerHTML = '';
        for (let i = 1; i <= 3; i++) {
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'input';
            inp.placeholder = `اسم اللاعب ${i}`;
            inp.id = `g2-name-${i}`;
            namesWrap.appendChild(inp);
            bindEnter(inp, start);
        }
    }

    function start() {
        players = [];
        for (let i = 1; i <= 3; i++) {
            const v = (el(`g2-name-${i}`).value || `لاعب ${i}`).trim();
            players.push(v);
        }
        scores = [0, 0, 0];
        totalQuestions = categories.length * 6;
        answeredCount = 0;
        finishMsg.textContent = '';
        renderScores();

        board.innerHTML = '';
        categories.forEach((cat, ci) => {
            const catDiv = document.createElement('div');
            catDiv.className = 'category';
            catDiv.innerHTML = `<h4>${cat.name}</h4>`;
            const grid = document.createElement('div');
            grid.className = 'qgrid';
            cat.values.forEach((val, qi) => {
                const b = document.createElement('button');
                b.className = 'qbtn';
                b.textContent = val;
                b.dataset.value = val;
                b.dataset.key = `${ci}-${qi}`;
                b.addEventListener('click', () => activateQuestion(b, val));
                grid.appendChild(b);
            });
            catDiv.appendChild(grid);
            board.appendChild(catDiv);
        });

        radiosWrap.innerHTML = '';
        players.forEach((p, i) => {
            const div = document.createElement('label');
            div.className = 'radio';
            div.innerHTML = `<input type="radio" name="g2-answer" value="${i}"><span>${p}</span>`;
            radiosWrap.appendChild(div);
        });
        const none = document.createElement('label');
        none.className = 'radio';
        none.innerHTML = `<input type="radio" name="g2-answer" value="-1"><span>ماحد جاوب</span>`;
        radiosWrap.appendChild(none);

        setup.classList.add('hidden');
        play.classList.remove('hidden');
    }

    function renderScores() {
        scoresEl.innerHTML = '';
        players.forEach((p, i) => {
            const d = document.createElement('div');
            d.className = 'score-card';
            d.innerHTML = `<b>${p}</b>${scores[i]} نقطة`;
            scoresEl.appendChild(d);
        });
    }

    function activateQuestion(btn, val) {
        if (activeBtn) {
            activeBtn.classList.remove('active');
        }
        activeBtn = btn;
        activeValue = Number(val);
        btn.classList.add('active');

        const r = qsa('input[name="g2-answer"]', radiosWrap);
        r.forEach(x => x.checked = false);

        stopTimer();
        timer.left = 30;
        timerEl.textContent = formatTime(timer.left);
        timerEl.hidden = false;
        timer.id = setInterval(() => {
            timer.left--;
            timerEl.textContent = formatTime(timer.left);
            if (timer.left <= 0) stopTimer();
        }, 1000);
        timer.running = true;
        pauseBtn.disabled = false;
        resumeBtn.disabled = true;
        awardBtn.disabled = false;
    }

    function pause() {
        if (!timer.running) return;
        clearInterval(timer.id);
        timer.running = false;
        pauseBtn.disabled = true;
        resumeBtn.disabled = false;
    }

    function resume() {
        if (timer.running) return;
        timer.id = setInterval(() => {
            timer.left--;
            timerEl.textContent = formatTime(timer.left);
            if (timer.left <= 0) stopTimer();
        }, 1000);
        timer.running = true;
        pauseBtn.disabled = false;
        resumeBtn.disabled = true;
    }

    function stopTimer() {
        if (timer.id) {
            clearInterval(timer.id);
            timer.id = null;
        }
        timer.running = false;
    }

    function award() {
        if (!activeBtn || activeBtn.classList.contains('taken')) return;
        const selected = qs('input[name="g2-answer"]:checked', radiosWrap);
        const idx = selected ? Number(selected.value) : null;
        if (idx === null) return;

        if (idx >= 0) scores[idx] += activeValue;

        renderScores();
        activeBtn.classList.remove('active');
        activeBtn.classList.add('taken');
        activeBtn.disabled = true;
        activeBtn = null;
        activeValue = 0;
        answeredCount++;
        stopTimer();
        pauseBtn.disabled = true;
        resumeBtn.disabled = true;
        awardBtn.disabled = true;
        timerEl.hidden = true;

        if (answeredCount >= totalQuestions) {
            const max = Math.max(...scores);
            const winners = players.filter((p, i) => scores[i] === max);
            finishMsg.classList.add('ok');
            finishMsg.textContent = `🏁 انتهت اللعبة — الفائز: ${winners.join(' ، ')}`;
        }
    }

    function reset() {
        stopTimer();
        play.classList.add('hidden');
        setup.classList.remove('hidden');
        board.innerHTML = '';
        radiosWrap.innerHTML = '';
        scoresEl.innerHTML = '';
        finishMsg.textContent = '';
    }

    setupNames();
    startBtn.addEventListener('click', start);
    resetBtn.addEventListener('click', reset);
    pauseBtn.addEventListener('click', pause);
    resumeBtn.addEventListener('click', resume);
    awardBtn.addEventListener('click', award);

    return { stop() { stopTimer(); }, reset };
})();

/* —————– Game 3: Simple Click Grid —————– */
const Game3Module = (() => {
    const grid = el('g3-grid');
    const refreshBtn = el('g3-refresh');
    const bank = [
        "تفاحة", "موز", "برتقال", "كمثرى", "عنب", "أناناس", "خوخ", "مانجو", "ليمون", "فراولة",
        "كرز", "رمان", "كيوي", "تين", "جوافة", "بطيخ", "شمام", "مشمش", "كتاب", "قلم",
        "نافذة", "مفتاح", "قهوة", "سرير", "مكتب", "كرسي", "طاولة", "هاتف", "حقيبة", "قميص",
        "حذاء", "سلسلة", "خريطة", "زهرة", "نخلة", "جسر", "قمر", "نهر", "شباك", "ساعة",
        "محفظة", "خاتم", "نظارة", "سيارة", "دراجة", "قطار", "طائرة", "سفينة", "مطار", "ميناء",
        "مدينة", "قرية", "صحراء", "جبال", "وادي", "شاطئ", "مدرسة", "جامعة", "مكتبة", "مستشفى",
        "حديقة", "ملعب", "كمبيوتر", "لوحة", "فأرة", "سماعة", "ميكروفون", "كاميرا", "شاشة", "برنامج",
        "تطبيق", "مجلد", "ملف", "كابل", "بطارية", "مصباح", "نافورة", "مرآة", "شجرة", "غابة",
        "بحر", "سماء", "نجم", "شمس", "غيمة", "مطر", "رياح", "ثلج", "جبل", "وجه",
        "يد", "رجل", "عين", "أذن", "فم", "قلب", "سمك", "طائر", "أسد", "نمر"
    ];
    let current = [];

    function render() {
        grid.innerHTML = '';
        const pool = [...bank];
        shuffle(pool);
        current = pool.slice(0, 30); // 5x6 grid
        current.forEach(word => {
            const d = document.createElement('div');
            d.className = 'cell';
            d.textContent = word;
            d.addEventListener('click', () => d.classList.toggle('selected'));
            grid.appendChild(d);
        });
    }

    refreshBtn.addEventListener('click', render);
    render();

    return { stop() { /* nothing */ } };
})();

/* —————– Game 4: Memory Recall —————– */
const Game4Module = (() => {
    const grid = el('g4-grid');
    const startBtn = el('g4-start');
    const input = el('g4-input');
    const submit = el('g4-submit');
    const inputRow = el('g4-input-row');
    const phaseEl = el('g4-phase');
    const timerEl = el('g4-timer');
    const msg = el('g4-msg');
    const scoreEl = el('g4-score');

    const bank = [
        "سفينة", "قطار", "طائرة", "دراجة", "مطار", "ميناء", "مدينة", "قرية", "صحراء", "جبال",
        "وادي", "شاطئ", "مدرسة", "جامعة", "مكتبة", "مستشفى", "حديقة", "ملعب", "كمبيوتر", "لوحة",
        "فأرة", "سماعة", "ميكروفون", "كاميرا", "شاشة", "برنامج", "تطبيق", "مجلد", "ملف", "كابل",
        "بطارية", "مصباح", "نافورة", "مرآة", "ساعة", "مفتاح", "محفظة", "خاتم", "نظارة"
    ];

    let all = [];
    let left = [];
    let showTimer = null, guessTimer = null;
    let showLeft = 30, guessLeft = 120;
    let score = 0;

    function start() {
        clearTimers();
        msg.textContent = '';
        score = 0;
        scoreEl.textContent = '';
        grid.innerHTML = '';
        input.value = '';
        input.disabled = true;
        submit.disabled = true;
        inputRow.classList.add('hidden');

        const pool = [...bank];
        shuffle(pool);
        all = pool.slice(0, 18);
        left = [...all];

        all.forEach(w => {
            const d = document.createElement('div');
            d.className = 'cell';
            d.textContent = w;
            d.dataset.word = w;
            grid.appendChild(d);
        });

        phaseEl.textContent = 'عرض الكلمات (30 ثانية)';
        timerEl.hidden = false;
        showLeft = 30;
        timerEl.textContent = formatTime(showLeft);
        showTimer = setInterval(() => {
            showLeft--;
            timerEl.textContent = formatTime(showLeft);
            if (showLeft <= 0) {
                clearInterval(showTimer);
                showTimer = null;
                hideAndStartGuess();
            }
        }, 1000);
    }

    function hideAndStartGuess() {
        qsa('.cell', grid).forEach(c => c.textContent = '❓');
        phaseEl.textContent = 'مرحلة التذكّر (دقيقتان)';
        inputRow.classList.remove('hidden');
        input.disabled = false;
        submit.disabled = false;
        input.focus();

        guessLeft = 120;
        timerEl.textContent = formatTime(guessLeft);
        guessTimer = setInterval(() => {
            guessLeft--;
            timerEl.textContent = formatTime(guessLeft);
            if (guessLeft <= 0) {
                finish();
            }
        }, 1000);
    }

    function submitGuess() {
        const g = input.value.trim();
        if (!g) return;
        input.value = '';
        const idx = left.findIndex(w => w.toLowerCase() === g.toLowerCase());
        if (idx >= 0) {
            const word = left[idx];
            left.splice(idx, 1);
            score++;
            scoreEl.textContent = `النقاط: ${score} من 18`;
            msg.classList.add('ok');
            msg.classList.remove('bad');
            msg.textContent = `✅ صحيح: ${word}`;
            const tile = qsa('.cell', grid).find(d => d.dataset.word && d.dataset.word.toLowerCase() === word.toLowerCase());
            if (tile) tile.textContent = word;
            if (left.length === 0) finish();
        } else {
            msg.classList.remove('ok');
            msg.classList.add('bad');
            msg.textContent = '❌ غير موجودة';
        }
        input.focus();
    }

    function revealRemaining() {
        qsa('.cell', grid).forEach(c => {
            if (c.textContent === '❓' && c.dataset.word) c.textContent = c.dataset.word;
        });
    }

    function finish() {
        clearTimers();
        input.disabled = true;
        submit.disabled = true;
        inputRow.classList.add('hidden');
        revealRemaining();
        phaseEl.textContent = 'انتهت اللعبة';
        timerEl.hidden = true;
        msg.classList.add('ok');
        msg.classList.remove('bad');
        msg.textContent = `🏁 انتهى الوقت! نتيجتك: ${score} من 18`;
    }

    function clearTimers() {
        if (showTimer) {
            clearInterval(showTimer);
            showTimer = null;
        }
        if (guessTimer) {
            clearInterval(guessTimer);
            guessTimer = null;
        }
    }

    startBtn.addEventListener('click', start);
    submit.addEventListener('click', submitGuess);
    bindEnter(input, submitGuess);

    return { stop() { clearTimers(); } };
})();

/* —————– Stop-All when navigating —————– */
function stopAll() {
    Game1Module.stop?.();
    Game2Module.stop?.();
    Game3Module.stop?.();
    Game4Module.stop?.();
}

/* —————– Defaults —————– */
showSection('home');
