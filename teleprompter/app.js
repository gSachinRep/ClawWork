/* ── AI Teleprompter — app.js ── */

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  script: '',
  words: [],           // { text, el, index }
  currentWordIdx: 0,
  isPlaying: false,
  autoScrollInterval: null,
  fontSize: 48,
  scrollSpeed: 5,
  lineWidth: 70,
  textColor: '#FFFFFF',
  bgColor: '#0a0a0a',
  mirrorMode: false,
  voiceMode: true,
  highlightMode: true,
  scrollY: 0,
  sessionType: 'meeting',
  apiKey: '',
  recognition: null,
  recognizing: false,
  voiceScrollDebt: 0,     // words ahead to scroll to
  manualScrollTimeout: null,
};

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const setupScreen    = $('setup-screen');
const prompterScreen = $('prompter-screen');
const scriptText     = $('script-text');
const prompterText   = $('prompter-text');
const prompterScroll = $('prompter-scroll-area');
const progressFill   = $('progress-fill');
const voiceIndicator = $('voice-indicator');
const voiceStatusText = $('voice-status-text');
const wordCountDisplay = $('word-count-display');
const timeDisplay    = $('time-display');
const currentHeard   = $('current-heard');
const focusLine      = $('focus-line');
const prompterControls = $('prompter-controls');
const prompterBg     = $('prompter-wrapper');

// ─── Setup: Tabs ──────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    tab.classList.add('active');
    $('tab-' + tab.dataset.tab).classList.remove('hidden');
  });
});

// ─── Session type buttons ─────────────────────────────────────────────────────
document.querySelectorAll('.session-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.session-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.sessionType = btn.dataset.type;
  });
});

// ─── File Upload ──────────────────────────────────────────────────────────────
const dropZone  = $('drop-zone');
const fileInput = $('file-input');

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) readFile(file);
});
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) readFile(fileInput.files[0]);
});

function readFile(file) {
  const reader = new FileReader();
  reader.onload = e => {
    scriptText.value = e.target.result;
    // switch to paste tab to show the text
    document.querySelectorAll('.tab')[0].click();
    dropZone.querySelector('p').textContent = `✓ Loaded: ${file.name}`;
  };
  reader.readAsText(file);
}

// ─── Sliders ─────────────────────────────────────────────────────────────────
function bindSlider(id, valId, cb, fmt) {
  const el = $(id), valEl = $(valId);
  el.addEventListener('input', () => { valEl.textContent = fmt(+el.value); cb(+el.value); });
}

bindSlider('font-size', 'font-size-val', v => { state.fontSize = v; }, v => v + 'px');
bindSlider('scroll-speed', 'scroll-speed-val', v => { state.scrollSpeed = v; }, v => ['','Very Slow','Slow','Slow','Medium','Medium','Medium','Fast','Fast','Very Fast','Max'][v]);
bindSlider('line-width', 'line-width-val', v => { state.lineWidth = v; }, v => v + '%');

// ─── Color swatches ───────────────────────────────────────────────────────────
document.querySelectorAll('.swatch').forEach(s => {
  s.addEventListener('click', () => {
    document.querySelectorAll('.swatch').forEach(x => x.classList.remove('active'));
    s.classList.add('active');
    state.textColor = s.dataset.color;
  });
});
document.querySelectorAll('.bg-swatch').forEach(s => {
  s.addEventListener('click', () => {
    document.querySelectorAll('.bg-swatch').forEach(x => x.classList.remove('active'));
    s.classList.add('active');
    state.bgColor = s.dataset.bg;
  });
});

// ─── Toggles ─────────────────────────────────────────────────────────────────
$('mirror-mode').addEventListener('change', e => { state.mirrorMode = e.target.checked; });
$('voice-mode').addEventListener('change', e => {
  state.voiceMode = e.target.checked;
  if (state.voiceMode && state.isPlaying) startRecognition();
  else stopRecognition();
});
$('highlight-mode').addEventListener('change', e => { state.highlightMode = e.target.checked; });

// ─── API Key handling ─────────────────────────────────────────────────────────
function loadApiKey() {
  const key = localStorage.getItem('teleprompter_api_key') || '';
  state.apiKey = key;
  if (key) {
    $('api-key-bar').classList.add('hidden');
    $('api-key-input').value = key;
    $('chat-api-key').value = key;
  }
}
loadApiKey();

$('save-key-btn').addEventListener('click', () => {
  const key = $('chat-api-key').value.trim();
  if (key) {
    state.apiKey = key;
    localStorage.setItem('teleprompter_api_key', key);
    $('api-key-bar').classList.add('hidden');
    addChatMsg('assistant', '✓ API key saved. I\'m ready to help you prepare!');
  }
});

$('api-key-input').addEventListener('change', () => {
  const key = $('api-key-input').value.trim();
  if (key) { state.apiKey = key; localStorage.setItem('teleprompter_api_key', key); }
});

// ─── Launch Teleprompter ──────────────────────────────────────────────────────
$('launch-btn').addEventListener('click', launchPrompter);

function launchPrompter() {
  const text = scriptText.value.trim();
  if (!text) {
    scriptText.focus();
    scriptText.style.borderColor = '#ff6b6b';
    setTimeout(() => scriptText.style.borderColor = '', 1500);
    return;
  }
  state.script = text;
  buildPrompterDOM();
  applyPrompterSettings();
  showScreen('prompter');
  state.isPlaying = true;
  updatePlayBtn();
  startAutoScroll();
  if (state.voiceMode) startRecognition();
}

// ─── Build Prompter DOM ───────────────────────────────────────────────────────
function buildPrompterDOM() {
  prompterText.innerHTML = '';
  state.words = [];
  state.currentWordIdx = 0;
  state.scrollY = 0;

  // Split into paragraphs then words
  const paragraphs = state.script.split(/\n\n+/);
  paragraphs.forEach((para, pi) => {
    const paraEl = document.createElement('p');
    paraEl.style.marginBottom = '1.2em';
    const rawWords = para.split(/\s+/).filter(Boolean);
    rawWords.forEach((word, wi) => {
      const span = document.createElement('span');
      span.className = 'word upcoming';
      span.textContent = word;
      const idx = state.words.length;
      span.dataset.idx = idx;
      state.words.push({ text: word, el: span, index: idx });
      paraEl.appendChild(span);
      if (wi < rawWords.length - 1) paraEl.appendChild(document.createTextNode(' '));
    });
    prompterText.appendChild(paraEl);
    if (pi < paragraphs.length - 1) {
      const br = document.createElement('div');
      br.style.height = '0.6em';
      prompterText.appendChild(br);
    }
  });

  updateWordCount();
}

function updateWordCount() {
  const total = state.words.length;
  const wpm = 130;
  const mins = Math.ceil(total / wpm);
  wordCountDisplay.textContent = `${total} words`;
  timeDisplay.textContent = `~${mins} min`;
}

// ─── Apply Settings to Prompter ───────────────────────────────────────────────
function applyPrompterSettings() {
  document.documentElement.style.setProperty('--font-size', state.fontSize + 'px');
  document.documentElement.style.setProperty('--line-width', state.lineWidth + '%');
  document.documentElement.style.setProperty('--prompter-text', state.textColor);
  document.documentElement.style.setProperty('--prompter-bg', state.bgColor);
  prompterScreen.style.background = state.bgColor;
  prompterBg.style.background = state.bgColor;
  document.querySelectorAll('.fade-top, .fade-bottom').forEach(el => el.style.background = '');
  const bg = state.bgColor;
  document.querySelector('.fade-top').style.background = `linear-gradient(to bottom, ${bg}, transparent)`;
  document.querySelector('.fade-bottom').style.background = `linear-gradient(to top, ${bg}, transparent)`;
  if (state.mirrorMode) prompterText.classList.add('mirror');
  else prompterText.classList.remove('mirror');
}

// ─── Auto Scroll ──────────────────────────────────────────────────────────────
function startAutoScroll() {
  stopAutoScroll();
  const pxPerSecond = state.scrollSpeed * 18;
  let last = null;
  function frame(ts) {
    if (!state.isPlaying) return;
    if (last === null) last = ts;
    const dt = (ts - last) / 1000;
    last = ts;
    state.scrollY += pxPerSecond * dt;
    prompterText.style.transform = `translateY(${-state.scrollY}px)`;
    updateProgress();
    state.autoScrollInterval = requestAnimationFrame(frame);
  }
  state.autoScrollInterval = requestAnimationFrame(frame);
}

function stopAutoScroll() {
  if (state.autoScrollInterval) {
    cancelAnimationFrame(state.autoScrollInterval);
    state.autoScrollInterval = null;
  }
}

function getMaxScroll() {
  return Math.max(0, prompterText.scrollHeight - prompterScroll.clientHeight);
}

function updateProgress() {
  const max = getMaxScroll();
  const pct = max > 0 ? Math.min(100, (state.scrollY / max) * 100) : 0;
  progressFill.style.width = pct + '%';
}

// ─── Voice-driven scroll ──────────────────────────────────────────────────────
function startRecognition() {
  if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
    voiceIndicator.classList.add('inactive');
    voiceStatusText.textContent = 'Voice not supported';
    return;
  }
  if (state.recognizing) return;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  state.recognition = new SR();
  state.recognition.continuous = true;
  state.recognition.interimResults = true;
  state.recognition.lang = 'en-US';
  state.recognizing = false;

  state.recognition.onstart = () => {
    state.recognizing = true;
    voiceIndicator.classList.remove('inactive');
    voiceStatusText.textContent = 'Listening...';
  };

  state.recognition.onresult = e => {
    let interimTranscript = '';
    let finalTranscript = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript.toLowerCase();
      if (e.results[i].isFinal) finalTranscript += t + ' ';
      else interimTranscript += t;
    }
    const heard = (finalTranscript || interimTranscript).trim();
    if (heard) {
      currentHeard.textContent = '🎙 ' + heard.slice(-60);
      matchAndAdvance(heard);
    }
  };

  state.recognition.onerror = e => {
    if (e.error !== 'no-speech') {
      voiceStatusText.textContent = 'Voice error';
      voiceIndicator.classList.add('inactive');
    }
  };

  state.recognition.onend = () => {
    state.recognizing = false;
    if (state.voiceMode && state.isPlaying) {
      setTimeout(() => startRecognition(), 300);
    } else {
      voiceIndicator.classList.add('inactive');
      voiceStatusText.textContent = 'Voice off';
    }
  };

  try { state.recognition.start(); } catch(e) {}
}

function stopRecognition() {
  if (state.recognition) {
    state.recognition.onend = null;
    try { state.recognition.stop(); } catch(e) {}
    state.recognition = null;
  }
  state.recognizing = false;
  voiceIndicator.classList.add('inactive');
  voiceStatusText.textContent = 'Voice off';
}

function matchAndAdvance(transcript) {
  const heardWords = transcript.toLowerCase().split(/\s+/).filter(Boolean);
  if (heardWords.length === 0 || state.currentWordIdx >= state.words.length) return;

  // Fuzzy match: look ahead up to 30 words for a run of heard words
  const lookAhead = 30;
  const searchFrom = state.currentWordIdx;
  const searchTo   = Math.min(state.words.length, searchFrom + lookAhead);

  let bestMatch = { score: 0, endIdx: state.currentWordIdx };

  for (let start = searchFrom; start < searchTo; start++) {
    let score = 0;
    for (let h = 0; h < heardWords.length; h++) {
      const wi = start + h;
      if (wi >= state.words.length) break;
      const scriptWord = state.words[wi].text.toLowerCase().replace(/[^a-z0-9]/g, '');
      const heardWord  = heardWords[h].replace(/[^a-z0-9]/g, '');
      if (scriptWord === heardWord) score++;
      else if (scriptWord.startsWith(heardWord) || heardWord.startsWith(scriptWord)) score += 0.5;
    }
    if (score > bestMatch.score) {
      bestMatch = { score, endIdx: start + heardWords.length };
    }
  }

  if (bestMatch.score >= Math.min(2, heardWords.length * 0.5)) {
    advanceTo(bestMatch.endIdx);
  }
}

function advanceTo(newIdx) {
  const oldIdx = state.currentWordIdx;
  if (newIdx <= oldIdx) return;
  state.currentWordIdx = Math.min(newIdx, state.words.length);

  if (state.highlightMode) {
    for (let i = oldIdx; i < newIdx && i < state.words.length; i++) {
      state.words[i].el.className = 'word spoken';
    }
    if (state.currentWordIdx < state.words.length) {
      state.words[state.currentWordIdx].el.className = 'word current';
    }
  }

  // Scroll to bring current word into center
  scrollToCurrentWord();
}

function scrollToCurrentWord() {
  if (state.currentWordIdx >= state.words.length) return;
  const wordEl = state.words[state.currentWordIdx].el;
  const rect = wordEl.getBoundingClientRect();
  const containerRect = prompterScroll.getBoundingClientRect();
  const targetY = state.scrollY + (rect.top - containerRect.top) - (containerRect.height / 2);
  smoothScrollTo(targetY);
}

function smoothScrollTo(targetY) {
  const maxY = prompterText.scrollHeight;
  const clamped = Math.max(0, Math.min(targetY, maxY));
  const diff = clamped - state.scrollY;
  if (Math.abs(diff) < 5) return;
  // Blend toward target over 0.8s by boosting scrollY
  state.scrollY += diff * 0.15;
}

// ─── Play / Pause ─────────────────────────────────────────────────────────────
function togglePlayPause() {
  state.isPlaying = !state.isPlaying;
  updatePlayBtn();
  if (state.isPlaying) {
    startAutoScroll();
    if (state.voiceMode) startRecognition();
  } else {
    stopAutoScroll();
    stopRecognition();
  }
}

function updatePlayBtn() {
  $('play-pause-btn').textContent = state.isPlaying ? '⏸ Pause' : '▶ Play';
}

// ─── Controls ─────────────────────────────────────────────────────────────────
$('play-pause-btn').addEventListener('click', togglePlayPause);

$('restart-btn').addEventListener('click', () => {
  state.scrollY = 0;
  state.currentWordIdx = 0;
  prompterText.style.transform = 'translateY(0)';
  state.words.forEach(w => { w.el.className = 'word upcoming'; });
  progressFill.style.width = '0%';
  if (!state.isPlaying) togglePlayPause();
});

$('back-btn').addEventListener('click', () => {
  stopAutoScroll();
  stopRecognition();
  state.isPlaying = false;
  showScreen('setup');
});

$('font-minus').addEventListener('click', () => {
  state.fontSize = Math.max(18, state.fontSize - 4);
  document.documentElement.style.setProperty('--font-size', state.fontSize + 'px');
});
$('font-plus').addEventListener('click', () => {
  state.fontSize = Math.min(120, state.fontSize + 4);
  document.documentElement.style.setProperty('--font-size', state.fontSize + 'px');
});

$('speed-down').addEventListener('click', () => {
  state.scrollSpeed = Math.max(1, state.scrollSpeed - 1);
  if (state.isPlaying) startAutoScroll();
});
$('speed-up').addEventListener('click', () => {
  state.scrollSpeed = Math.min(10, state.scrollSpeed + 1);
  if (state.isPlaying) startAutoScroll();
});

$('fullscreen-btn').addEventListener('click', () => {
  if (!document.fullscreenElement) prompterScreen.requestFullscreen().catch(() => {});
  else document.exitFullscreen();
});

let controlsVisible = true;
$('hide-controls-btn').addEventListener('click', () => {
  controlsVisible = !controlsVisible;
  prompterControls.classList.toggle('hidden', !controlsVisible);
  $('hide-controls-btn').textContent = controlsVisible ? 'Hide' : 'Show';
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if ($('prompter-screen').classList.contains('hidden')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  switch (e.key) {
    case ' ': e.preventDefault(); togglePlayPause(); break;
    case 'ArrowUp':   state.scrollY = Math.max(0, state.scrollY - 80); break;
    case 'ArrowDown': state.scrollY += 80; break;
    case '+': case '=': $('font-plus').click(); break;
    case '-': $('font-minus').click(); break;
    case 'f': case 'F': $('fullscreen-btn').click(); break;
    case 'h': case 'H': $('hide-controls-btn').click(); break;
    case 'r': case 'R': $('restart-btn').click(); break;
  }
});

// ─── Screen switching ─────────────────────────────────────────────────────────
function showScreen(name) {
  setupScreen.classList.toggle('active', name === 'setup');
  setupScreen.classList.toggle('hidden', name !== 'setup');
  prompterScreen.classList.toggle('active', name === 'prompter');
  prompterScreen.classList.toggle('hidden', name !== 'prompter');
}

// ─── AI Generate Script ───────────────────────────────────────────────────────
$('generate-btn').addEventListener('click', async () => {
  const topic = $('ai-topic').value.trim();
  if (!topic) { $('ai-topic').focus(); return; }
  const key = state.apiKey || $('api-key-input').value.trim();
  if (!key) { $('api-key-input').focus(); return; }
  state.apiKey = key;

  const btn = $('generate-btn');
  btn.disabled = true;
  btn.innerHTML = '<span class="thinking-dots"><span>·</span><span>·</span><span>·</span></span>';

  const systemPrompt = getSystemPromptForType(state.sessionType);

  try {
    const result = await callClaude(key, [
      { role: 'user', content: `Generate a professional teleprompter script for a ${state.sessionType}.\n\nContext: ${topic}\n\nFormat it as clear paragraphs optimized for reading aloud. Include natural pauses (blank lines). Keep it conversational and confident.` }
    ], systemPrompt);

    scriptText.value = result;
    document.querySelectorAll('.tab')[0].click(); // switch to paste tab
    btn.innerHTML = '<span>✓ Script Ready — Edit if needed</span>';
    setTimeout(() => { btn.innerHTML = '<span>✨ Generate Script</span>'; btn.disabled = false; }, 3000);
  } catch (err) {
    btn.innerHTML = '<span>✗ Error — Check API key</span>';
    btn.disabled = false;
    setTimeout(() => { btn.innerHTML = '<span>✨ Generate Script</span>'; }, 2000);
  }
});

function getSystemPromptForType(type) {
  const prompts = {
    meeting:      'You are a professional communications coach. Write crisp, confident meeting scripts.',
    interview:    'You are a career coach. Write compelling interview scripts that highlight achievements clearly.',
    training:     'You are a training facilitator. Write engaging, instructional scripts with clear structure.',
    presentation: 'You are a presentation coach. Write dynamic scripts with strong openings and clear takeaways.',
  };
  return prompts[type] || prompts.meeting;
}

// ─── AI Chat ──────────────────────────────────────────────────────────────────
$('chat-send').addEventListener('click', sendChat);
$('chat-input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); } });

async function sendChat() {
  const input = $('chat-input');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';

  const key = state.apiKey || localStorage.getItem('teleprompter_api_key');
  if (!key) {
    $('api-key-bar').classList.remove('hidden');
    addChatMsg('assistant', 'Please enter your Anthropic API key above to enable AI features.');
    return;
  }
  state.apiKey = key;

  addChatMsg('user', msg);
  const thinkingEl = addChatMsg('assistant', '<span class="thinking-dots"><span>·</span><span>·</span><span>·</span></span>', true);

  const scriptContext = scriptText.value.trim() ? `\n\nCurrent script:\n---\n${scriptText.value.trim().slice(0, 1500)}\n---` : '';
  const systemMsg = `You are an AI coach helping someone prepare for a ${state.sessionType}. Be concise, specific, and practical. If asked to improve or rewrite the script, output only the improved script text.${scriptContext}`;

  try {
    const history = getChatHistory();
    history.push({ role: 'user', content: msg });
    const reply = await callClaude(key, history, systemMsg);
    thinkingEl.querySelector('.msg-bubble').innerHTML = escapeHtml(reply).replace(/\n/g, '<br>');

    // If reply looks like a full script rewrite, offer to apply it
    if (reply.length > 200 && msg.toLowerCase().includes('rewrite') || msg.toLowerCase().includes('improve') || msg.toLowerCase().includes('generate')) {
      const applyBtn = document.createElement('button');
      applyBtn.className = 'btn-small';
      applyBtn.style.marginTop = '10px';
      applyBtn.textContent = '→ Use as Script';
      applyBtn.addEventListener('click', () => {
        scriptText.value = reply;
        document.querySelectorAll('.tab')[0].click();
        applyBtn.textContent = '✓ Applied';
        applyBtn.disabled = true;
      });
      thinkingEl.querySelector('.msg-bubble').appendChild(applyBtn);
    }
  } catch (err) {
    thinkingEl.querySelector('.msg-bubble').textContent = 'Error: ' + (err.message || 'Request failed. Check your API key.');
  }
}

function getChatHistory() {
  const msgs = $('chat-messages').querySelectorAll('.chat-msg');
  const history = [];
  msgs.forEach(m => {
    const role = m.classList.contains('user') ? 'user' : 'assistant';
    const text = m.querySelector('.msg-bubble')?.textContent?.trim();
    if (text && !text.includes('···')) history.push({ role, content: text });
  });
  return history.slice(-10); // last 10 for context
}

function addChatMsg(role, html, raw = false) {
  const container = $('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  const avatar = document.createElement('span');
  avatar.className = 'msg-avatar';
  avatar.textContent = role === 'assistant' ? '✨' : '👤';
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  if (raw) bubble.innerHTML = html;
  else bubble.innerHTML = escapeHtml(html).replace(/\n/g, '<br>');
  div.appendChild(avatar);
  div.appendChild(bubble);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ─── Claude API call ──────────────────────────────────────────────────────────
async function callClaude(apiKey, messages, system = '') {
  const body = {
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages,
  };
  if (system) body.system = system;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-calls': 'true',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.content[0].text;
}

// ─── Init ─────────────────────────────────────────────────────────────────────
// Show API key bar only if no key saved
if (!state.apiKey) {
  $('api-key-bar').classList.remove('hidden');
} else {
  $('api-key-bar').classList.add('hidden');
}

// Sync slider display values on load
$('font-size-val').textContent = $('font-size').value + 'px';
$('scroll-speed-val').textContent = 'Medium';
$('line-width-val').textContent = $('line-width').value + '%';
