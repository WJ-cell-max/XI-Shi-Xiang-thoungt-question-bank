(function () {
  'use strict';

  var BANK = window.QUESTION_BANK || [];
  var $ = function (id) { return document.getElementById(id); };

  // 题库结构: [type, num, text, [[k,v],...], answer]
  var state = {
    mode: 'all',
    count: 20,
    deck: [],
    pos: 0,
    right: 0,
    wrong: 0,
    answered: 0,
    wrongList: [],
    startTime: 0,
    timerId: null,
    locked: false,
    selected: new Set(),
    current: null,
    advanceToken: 0
  };

  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function showScreen(id) {
    ['screen-start', 'screen-quiz', 'screen-result'].forEach(function (s) {
      $(s).classList.toggle('active', s === id);
    });
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function initStats() {
    var single = BANK.filter(function (q) { return q[0] === 'single'; }).length;
    var multi = BANK.filter(function (q) { return q[0] === 'multi'; }).length;
    $('stat-total').textContent = BANK.length;
    $('stat-single').textContent = single;
    $('stat-multi').textContent = multi;
  }

  function bindSegmentGroup(id, key, parse) {
    var group = $(id);
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('.seg');
      if (!btn) return;
      Array.prototype.forEach.call(group.querySelectorAll('.seg'), function (b) {
        b.classList.remove('active');
      });
      btn.classList.add('active');
      state[key] = parse(btn.dataset[key === 'mode' ? 'mode' : 'count']);
    });
  }

  function startQuiz() {
    var pool = BANK.slice();
    if (state.mode !== 'all') {
      pool = pool.filter(function (q) { return q[0] === state.mode; });
    }
    shuffle(pool);
    if (state.count > 0) pool = pool.slice(0, state.count);
    state.deck = pool;
    state.pos = 0;
    state.right = 0;
    state.wrong = 0;
    state.answered = 0;
    state.wrongList = [];
    state.startTime = Date.now();
    showScreen('screen-quiz');
    updateScore();
    startTimer();
    renderQuestion();
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerId = setInterval(function () {
      $('timer-label').textContent = fmtTime(Date.now() - state.startTime);
    }, 1000);
    $('timer-label').textContent = '00:00';
  }

  function currentQuestion() { return state.deck[state.pos]; }

  function renderQuestion() {
    var q = currentQuestion();
    state.current = q;
    state.locked = false;
    state.selected = new Set();
    state.advanceToken++;

    var type = q[0], num = q[1], text = q[2], options = q[3];
    var isMulti = type === 'multi';

    $('q-type').textContent = isMulti ? '多选题' : '单选题';
    $('q-type').classList.toggle('multi', isMulti);
    $('q-index').textContent = '题库第 ' + num + ' 题';
    $('q-text').textContent = text;
    $('q-feedback').textContent = '';
    $('q-feedback').className = 'q-feedback';

    $('progress-label').textContent = '第 ' + (state.pos + 1) + ' / ' + state.deck.length + ' 题';
    $('progress-fill').style.width = ((state.pos) / state.deck.length * 100) + '%';

    $('btn-submit').classList.toggle('hide', !isMulti);
    $('btn-next').classList.remove('show');

    var box = $('options');
    box.innerHTML = '';
    options.forEach(function (opt) {
      var key = opt[0], val = opt[1];
      var div = document.createElement('div');
      div.className = 'option';
      div.dataset.key = key;
      var k = document.createElement('span');
      k.className = 'key';
      k.textContent = key;
      var v = document.createElement('span');
      v.className = 'val';
      v.textContent = val;
      div.appendChild(k);
      div.appendChild(v);
      div.addEventListener('click', function () { onOptionClick(key); });
      box.appendChild(div);
    });
  }

  function onOptionClick(key) {
    if (state.locked) return;
    var isMulti = state.current[0] === 'multi';
    if (isMulti) {
      if (state.selected.has(key)) state.selected.delete(key);
      else state.selected.add(key);
      syncSelection();
    } else {
      state.selected = new Set([key]);
      syncSelection();
      // 单选：点选即判题（快问快答）
      submitAnswer();
    }
  }

  function syncSelection() {
    Array.prototype.forEach.call($('options').children, function (el) {
      el.classList.toggle('selected', state.selected.has(el.dataset.key));
    });
  }

  function submitAnswer() {
    if (state.locked || state.selected.size === 0) return;
    var q = state.current;
    var answer = q[4].split('').sort().join('');
    var picked = Array.from(state.selected).sort().join('');
    var correct = picked === answer;
    state.locked = true;
    state.answered++;

    if (correct) state.right++;
    else {
      state.wrong++;
      state.wrongList.push({ q: q, picked: picked });
    }
    updateScore();

    // 标记选项
    Array.prototype.forEach.call($('options').children, function (el) {
      var key = el.dataset.key;
      el.classList.add('disabled');
      if (answer.indexOf(key) !== -1) el.classList.add('correct');
      else if (state.selected.has(key)) el.classList.add('incorrect');
    });

    var fb = $('q-feedback');
    if (correct) {
      fb.className = 'q-feedback ok';
      fb.textContent = '✓ 回答正确！';
    } else {
      fb.className = 'q-feedback no';
      fb.innerHTML = '✗ 回答错误<span class="ans">正确答案：' + answer + '</span>';
    }

    var isLast = state.pos >= state.deck.length - 1;
    $('btn-submit').classList.add('hide');
    $('btn-next').classList.add('show');
    $('btn-next').textContent = isLast ? '查看成绩 →' : '下一题 →';
    // 由用户手动点「下一题」，不再自动跳
  }

  function nextQuestion() {
    if (state.pos >= state.deck.length - 1) { endQuiz(); return; }
    state.pos++;
    renderQuestion();
  }

  function updateScore() {
    $('score-right').textContent = state.right;
    $('score-wrong').textContent = state.wrong;
    var rate = state.answered > 0 ? Math.round(state.right / state.answered * 100) : 0;
    $('score-rate').textContent = state.answered > 0 ? rate + '%' : '--';
  }

  function endQuiz() {
    clearInterval(state.timerId);
    var elapsed = Date.now() - state.startTime;
    var answered = state.answered;
    var rate = answered > 0 ? Math.round(state.right / answered * 100) : 0;

    $('result-right').textContent = state.right;
    $('result-wrong').textContent = state.wrong;
    $('result-total').textContent = answered;
    $('result-time').textContent = fmtTime(elapsed);
    $('result-rate').textContent = rate;
    $('result-subtitle').textContent = rate >= 90 ? '太棒了，稳稳拿捏！' :
      rate >= 70 ? '不错，继续巩固！' : '还需加油，多刷几遍！';

    var icon = $('result-icon');
    icon.textContent = rate >= 70 ? '✓' : '✗';
    icon.style.background = rate >= 70 ? 'var(--green-soft)' : 'var(--wrong-soft)';
    icon.style.color = rate >= 70 ? 'var(--green)' : 'var(--wrong)';

    var list = $('wrong-list');
    list.innerHTML = '';
    $('wrong-count').textContent = state.wrongList.length;
    if (state.wrongList.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'wrong-empty';
      empty.textContent = '🎉 全部答对，没有错题！';
      list.appendChild(empty);
    } else {
      state.wrongList.forEach(function (item) {
        var q = item.q;
        var answer = q[4];
        var picked = item.picked;
        var div = document.createElement('div');
        div.className = 'wrong-item';

        var wq = document.createElement('div');
        wq.className = 'wq';
        wq.textContent = q[2];
        div.appendChild(wq);

        // 列出所有选项，标出正确答案与用户所答
        var listOpts = document.createElement('div');
        listOpts.className = 'wrong-opts';
        q[3].forEach(function (opt) {
          var key = opt[0], val = opt[1];
          var isAnswer = answer.indexOf(key) !== -1;
          var isPicked = picked.indexOf(key) !== -1;
          var row = document.createElement('div');
          row.className = 'wrong-opt' + (isAnswer ? ' is-answer' : '') + (isPicked ? ' is-picked' : '');
          var k = document.createElement('span');
          k.className = 'wk';
          k.textContent = key;
          var v = document.createElement('span');
          v.className = 'wv';
          v.textContent = val;
          var tag = document.createElement('span');
          tag.className = 'wt';
          if (isAnswer && isPicked) tag.textContent = '✓ 你选对';
          else if (isAnswer) tag.textContent = '✓ 正确答案';
          else if (isPicked) tag.textContent = '✗ 你选错';
          row.appendChild(k);
          row.appendChild(v);
          row.appendChild(tag);
          listOpts.appendChild(row);
        });
        div.appendChild(listOpts);

        var wa = document.createElement('div');
        wa.className = 'wa';
        wa.innerHTML = '你的答案 <span class="no">' + (picked || '未答') +
          '</span> · 正确答案 <span class="yes">' + answer + '</span>';
        div.appendChild(wa);
        list.appendChild(div);
      });
    }
    showScreen('screen-result');
  }

  // ---------- 事件绑定 ----------
  $('btn-start').addEventListener('click', startQuiz);
  $('btn-stop').addEventListener('click', endQuiz);
  $('btn-submit').addEventListener('click', submitAnswer);
  $('btn-next').addEventListener('click', nextQuestion);
  $('btn-again').addEventListener('click', startQuiz);
  $('btn-back').addEventListener('click', function () { showScreen('screen-start'); });

  bindSegmentGroup('mode-group', 'mode', function (v) { return v; });
  bindSegmentGroup('count-group', 'count', function (v) { return parseInt(v, 10); });

  document.addEventListener('keydown', function (e) {
    if (!$('screen-quiz').classList.contains('active')) return;
    var k = e.key.toUpperCase();
    if (/^[A-F]$/.test(k)) {
      onOptionClick(k);
    } else if (e.key === 'Enter') {
      if (!state.locked && state.current && state.current[0] === 'multi') submitAnswer();
      else if (state.locked) nextQuestion();
    } else if (k === 'S' || e.key === 'Escape') {
      endQuiz();
    }
  });

  initStats();
})();
