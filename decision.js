import { shuffle } from './content.js?v=17';
import { readData, writeData } from './storage.js';

export const DECISION_PRESETS = Object.freeze({
  calm: { label: '舒缓', look: 2.0, answer: 1.2 },
  standard: { label: '标准', look: 1.5, answer: 1.0 },
  fast: { label: '极速', look: 0.9, answer: 0.7 }
});

export const BLANK_MS = 200;

const STROOP_ITEMS = [
  { name: '红', hex: '#c93b32' },
  { name: '蓝', hex: '#2266bc' },
  { name: '绿', hex: '#1f7a4c' },
  { name: '橙', hex: '#c85c0b' },
  { name: '紫', hex: '#88378b' }
];

export function sanitizeSeconds(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0.5 || num > 60) return fallback;
  return Math.round(num * 100) / 100;
}

const pairs = STROOP_ITEMS.flatMap(word => STROOP_ITEMS.map(ink => ({ word, ink })));

export function createDecisionStream(random = Math.random) {
  let stimuli = [];
  let rules = [];
  let previous;
  return () => {
    if (!stimuli.length) {
      stimuli = shuffle(pairs, random);
      if (stimuli.at(-1) === previous) {
        [stimuli[0], stimuli[stimuli.length - 1]] = [stimuli.at(-1), stimuli[0]];
      }
    }
    if (!rules.length) rules = shuffle(['word', 'ink'], random);
    previous = stimuli.pop();
    const { word, ink } = previous;
    const rule = rules.pop();
    return {
      rule,
      question: rule === 'word' ? '只看字' : '只看颜色',
      word: word.name,
      inkName: ink.name,
      inkHex: ink.hex,
      answer: rule === 'word' ? word.name : ink.name + '色',
      reason: word === ink ? '字和颜色都指向' + ink.name + '色' : '字是「' + word.name + '」，颜色是' + ink.name + '色'
    };
  };
}

export function initDecision(storage) {
  const byId = name => document.getElementById('decision-' + name);
  const panel = byId('panel');
  const stage = byId('stage');
  const phaseDot = byId('phase-dot');
  const phaseText = byId('phase-text');
  const meterBar = byId('meter-bar');
  const questionEl = byId('question');

  const stroopWord = byId('stroop-word');

  const visualCueEl = byId('visual-cue');
  const answerEl = byId('answer');
  const reasonEl = byId('reason');
  const playBtn = byId('play');
  const stepBtn = byId('step');
  const focusBtn = byId('focus-toggle');
  const focusExitBtn = byId('focus-exit');
  const presetButtons = [...document.querySelectorAll('[data-decision-preset]')];
  const lookInput = byId('look-seconds');
  const answerInput = byId('answer-seconds');
  const noteEl = byId('note');
  const announceEl = byId('announcement');

  let lookSeconds = sanitizeSeconds(readData(storage, 'decision-look-seconds', 1.5), 1.5);
  let answerSeconds = sanitizeSeconds(readData(storage, 'decision-answer-seconds', 1.0), 1.0);
  lookInput.value = String(lookSeconds);
  answerInput.value = String(answerSeconds);

  const nextTrial = createDecisionStream();
  let trial = nextTrial();
  let phase = 'cue'; // 'cue' | 'reveal' | 'blank'
  let timer = null;
  let firstVisit = true;
  let beatFlip = false;

  function syncPresetButtons() {
    for (const btn of presetButtons) {
      const preset = DECISION_PRESETS[btn.dataset.decisionPreset];
      const active = Boolean(preset && preset.look === lookSeconds && preset.answer === answerSeconds);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  function currentDurationMs() {
    if (phase === 'blank') return BLANK_MS;
    return (phase === 'cue' ? lookSeconds : answerSeconds) * 1000;
  }

  function render(announceManual = false) {
    const running = timer !== null;
    stage.dataset.phase = phase;
    stage.dataset.running = String(running);
    phaseDot.classList.toggle('paused', !running);
    phaseText.textContent = running ? (phase === 'reveal' ? '核对答案' : '心里作答') : '已暂停';

    questionEl.textContent = trial.question;
    stroopWord.textContent = trial.word;
    stroopWord.style.color = trial.inkHex;
    stroopWord.setAttribute('aria-label', `${trial.inkName}色的${trial.word}字`);

    visualCueEl.hidden = phase !== 'reveal' || trial.rule !== 'ink';
    visualCueEl.style.setProperty('--glyph-color', trial.inkHex);
    if (phase === 'reveal') {
      answerEl.textContent = trial.answer;
      delete answerEl.dataset.tone;
      reasonEl.textContent = trial.reason;
      stepBtn.textContent = '下一题';
    } else {
      answerEl.textContent = '心里作答';
      answerEl.dataset.tone = 'placeholder';
      reasonEl.textContent = '';
      stepBtn.textContent = '看答案';
    }

    playBtn.textContent = running ? '暂停' : '继续';

    if (running && phase !== 'blank') {
      beatFlip = !beatFlip;
      meterBar.style.setProperty('--beat-ms', `${currentDurationMs()}ms`);
      meterBar.dataset.beat = beatFlip ? 'a' : 'b';
    } else {
      delete meterBar.dataset.beat;
    }

    if (announceManual) {
      if (phase === 'cue') {
        const desc = stroopWord.getAttribute('aria-label');
        announceEl.textContent = `${trial.question}。${desc}。`;
      } else if (phase === 'reveal') {
        announceEl.textContent = `答案：${trial.answer}。${trial.reason}`;
      }
    }
  }

  function scheduleNext() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (phase === 'cue') {
        phase = 'reveal';
      } else if (phase === 'reveal') {
        phase = 'blank';
      } else {
        trial = nextTrial();
        phase = 'cue';
      }
      scheduleNext();
      render(false);
    }, currentDurationMs());
  }

  function start() {
    if (timer !== null) return;
    if (phase === 'blank') {
      trial = nextTrial();
      phase = 'cue';
    }
    scheduleNext();
    render(false);
  }

  function pause(announcePause = false) {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    if (phase === 'blank') {
      trial = nextTrial();
      phase = 'cue';
    }
    render(announcePause);
  }

  function setFocus(enabled) {
    const active = Boolean(enabled);
    document.body.classList.toggle('decision-focus', active);
    focusBtn.setAttribute('aria-pressed', String(active));
    focusBtn.setAttribute('aria-label', active ? '退出专注模式' : '进入专注模式');
    focusExitBtn.hidden = !active;
    for (const selector of ['.site-header', '#decision-panel .intro']) {
      const node = document.querySelector(selector);
      if (node) node.inert = active;
    }
    (active ? focusExitBtn : focusBtn).focus();
  }

  function toggle() {
    if (timer === null) start();
    else pause(true);
  }

  function stepForward(manual = true) {
    const wasRunning = timer !== null;
    if (phase === 'cue') {
      phase = 'reveal';
    } else {
      trial = nextTrial();
      phase = 'cue';
    }
    if (wasRunning) scheduleNext();
    render(manual);
  }

  function show() {
    if (firstVisit && !document.hidden && !panel.hidden) {
      firstVisit = false;
      start();
    }
  }

  function applyPace(nextLook, nextAnswer, feedbackText = '') {
    lookSeconds = sanitizeSeconds(nextLook, lookSeconds);
    answerSeconds = sanitizeSeconds(nextAnswer, answerSeconds);
    lookInput.value = String(lookSeconds);
    answerInput.value = String(answerSeconds);
    writeData(storage, 'decision-look-seconds', lookSeconds);
    writeData(storage, 'decision-answer-seconds', answerSeconds);
    syncPresetButtons();
    if (feedbackText) noteEl.textContent = feedbackText;
    if (timer !== null && phase !== 'blank') {
      scheduleNext();
      render(false);
    }
  }

  function bindSecondsInput(input, key, getVal, setVal) {
    input.addEventListener('input', () => {
      noteEl.textContent = '';
      if (!input.validity.valid) return;
      const next = sanitizeSeconds(input.valueAsNumber, getVal());
      setVal(next);
      writeData(storage, key, next);
      syncPresetButtons();
      if (timer !== null && phase !== 'blank') {
        scheduleNext();
        render(false);
      }
    });
    input.addEventListener('blur', () => {
      if (input.validity.valid && Number.isFinite(input.valueAsNumber)) {
        const clean = sanitizeSeconds(input.valueAsNumber, getVal());
        setVal(clean);
        input.value = String(clean);
        syncPresetButtons();
        return;
      }
      input.value = String(getVal());
      noteEl.textContent = `可输入 0.5 至 60 秒，当前使用 ${getVal()} 秒。`;
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') input.blur();
    });
  }

  bindSecondsInput(lookInput, 'decision-look-seconds', () => lookSeconds, v => { lookSeconds = v; });
  bindSecondsInput(answerInput, 'decision-answer-seconds', () => answerSeconds, v => { answerSeconds = v; });

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const preset = DECISION_PRESETS[btn.dataset.decisionPreset];
      if (!preset) return;
      applyPace(preset.look, preset.answer, `已切换到${preset.label}：看图 ${preset.look} 秒 · 看答案 ${preset.answer} 秒`);
    });
  }

  playBtn.addEventListener('click', toggle);
  stepBtn.addEventListener('click', () => stepForward(true));
  focusBtn.addEventListener('click', () => setFocus(!document.body.classList.contains('decision-focus')));
  focusExitBtn.addEventListener('click', () => setFocus(false));

  stage.addEventListener('click', event => {
    if (event.target.closest('button')) return;
    if (window.getSelection?.().toString()) return;
    stepForward(true);
  });

  document.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (document.querySelector('dialog[open]') || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    if (event.key === 'Escape' && document.body.classList.contains('decision-focus')) {
      event.preventDefault();
      setFocus(false);
      return;
    }
    if (event.target.matches('input,textarea,select,[contenteditable="true"]')) return;
    if (event.code === 'Space') {
      if (event.target.closest('button,summary,a')) return;
      event.preventDefault();
      toggle();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepForward(true);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const delta = event.key === 'ArrowUp' ? -0.2 : 0.2;
      applyPace(lookSeconds + delta, answerSeconds + delta, `节奏已调为：看图 ${sanitizeSeconds(lookSeconds + delta, lookSeconds)} 秒 · 看答案 ${sanitizeSeconds(answerSeconds + delta, answerSeconds)} 秒`);
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      setFocus(!document.body.classList.contains('decision-focus'));
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(false);
    else show();
  });
  window.addEventListener('pagehide', () => pause(false));

  syncPresetButtons();
  render(false);
  return {
    show,
    suspend() {
      pause(false);
      if (document.body.classList.contains('decision-focus')) setFocus(false);
    }
  };
}
