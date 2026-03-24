<template>
  <div class="code-viewer">
    <div class="panel-header">
      <span><span class="icon">📝</span>代码规划</span>
      <div class="header-actions">
        <select
          v-if="store.codeHistory.length > 1"
          v-model="selectedAttempt"
          class="attempt-select"
        >
          <option
            v-for="item in store.codeHistory"
            :key="item.attempt"
            :value="item.attempt"
          >
            第 {{ item.attempt }} 次规划
          </option>
        </select>
      </div>
    </div>

    <!-- Code display area -->
    <div class="code-area" v-if="displayCode">
      <div class="code-lines" ref="codeContainer">
        <div
          v-for="(line, i) in codeLines"
          :key="i"
          class="code-line"
          :class="{
            'line-active': i + 1 === store.currentLine && isCurrentPlan,
            'line-breakpoint': store.breakpoints.has(i + 1),
            'line-executed': isCurrentPlan && store.currentLine > 0 && i + 1 < store.currentLine,
          }"
          @click="toggleBreakpoint(i + 1)"
        >
          <div class="line-gutter">
            <span class="breakpoint-area">
              <span class="breakpoint-dot" v-if="store.breakpoints.has(i + 1)"></span>
            </span>
            <span class="line-number">{{ i + 1 }}</span>
          </div>
          <div class="line-content">
            <span v-html="highlightLine(line)"></span>
          </div>
          <div class="line-indicator-arrow" v-if="i + 1 === store.currentLine && isCurrentPlan">
            ➤
          </div>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div class="empty-state" v-else>
      <div class="empty-icon">📋</div>
      <p>提交任务后，AI 将生成 JavaScript 代码规划</p>
      <p class="empty-hint">代码将使用内建函数 llmcall / agentcall / gencall 实现任务</p>
    </div>

    <!-- Execution Control Bar -->
    <div class="exec-bar" v-if="displayCode">
      <!-- Paused state: prominent step/continue buttons -->
      <div class="exec-bar-content" v-if="store.isPaused">
        <div class="exec-status paused">
          <span class="status-icon">⏸</span>
          已暂停在第 {{ store.currentLine }} 行
        </div>
        <div class="exec-actions">
          <button class="exec-btn exec-btn-step" @click="store.stepNext()">
            ⤵ 步进下一步
            <span class="shortcut">F10</span>
          </button>
          <button class="exec-btn exec-btn-continue" @click="store.continueExec()">
            ▶ 继续执行
            <span class="shortcut">F5</span>
          </button>
          <button class="exec-btn exec-btn-stop" @click="store.stopExec()">
            ⏹ 停止
          </button>
        </div>
      </div>

      <!-- Executing in run mode -->
      <div class="exec-bar-content" v-else-if="store.phase === 'executing' && !store.isPaused">
        <div class="exec-status running">
          <span class="status-icon spinning">⚡</span>
          正在执行第 {{ store.currentLine }} 行...
        </div>
        <div class="exec-actions">
          <button class="exec-btn exec-btn-pause" @click="store.pauseExec()">
            ⏸ 暂停
          </button>
          <button class="exec-btn exec-btn-stop" @click="store.stopExec()">
            ⏹ 停止
          </button>
        </div>
      </div>

      <!-- Planning phase -->
      <div class="exec-bar-content" v-else-if="store.phase === 'planning' || store.phase === 'replanning'">
        <div class="exec-status planning">
          <span class="status-icon spinning">🧠</span>
          {{ store.phase === 'replanning' ? '重新规划中...' : 'AI 正在生成代码规划...' }}
        </div>
      </div>

      <!-- Installing dependencies -->
      <div class="exec-bar-content" v-else-if="store.phase === 'dependencies'">
        <div class="exec-status deps">
          <span class="status-icon spinning">📦</span>
          安装依赖中...
        </div>
      </div>

      <!-- Complete -->
      <div class="exec-bar-content" v-else-if="store.phase === 'complete'">
        <div class="exec-status complete">
          <span class="status-icon">✅</span>
          执行完成
        </div>
      </div>

      <!-- Failed -->
      <div class="exec-bar-content" v-else-if="store.phase === 'failed'">
        <div class="exec-status failed">
          <span class="status-icon">❌</span>
          执行失败（{{ store.attempt }}/{{ store.maxAttempts }} 次尝试）
        </div>
      </div>

      <!-- Idle with code displayed (from previous run) -->
      <div class="exec-bar-content" v-else-if="store.phase === 'idle' || store.phase === 'stopped'">
        <div class="exec-status idle">
          <span class="status-icon">💤</span>
          {{ store.phase === 'stopped' ? '已停止' : '就绪 — 提交新任务开始执行' }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
const codeContainer = ref(null);
const selectedAttempt = ref(1);

const isCurrentPlan = computed(() => {
  if (store.codeHistory.length === 0) return false;
  const latest = store.codeHistory[store.codeHistory.length - 1];
  return selectedAttempt.value === latest.attempt;
});

const displayCode = computed(() => {
  if (store.codeHistory.length === 0) return '';
  const item = store.codeHistory.find((h) => h.attempt === selectedAttempt.value);
  return item ? item.code : store.code;
});

const codeLines = computed(() => {
  return displayCode.value ? displayCode.value.split('\n') : [];
});

function toggleBreakpoint(line) {
  store.toggleBreakpoint(line);
}

function highlightLine(line) {
  let text = line
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const tokens = [];
  text = text.replace(
    /(["'`])(?:(?!\1|\\).|\\.)*?\1|\/\/.*/g,
    (match) => {
      const i = tokens.length;
      if (match.startsWith('//')) {
        tokens.push(`<span class="hl-comment">${match}</span>`);
      } else {
        tokens.push(`<span class="hl-string">${match}</span>`);
      }
      return `\x00T${i}\x00`;
    }
  );

  text = text
    .replace(
      /\b(const|let|var|function|async|await|return|if|else|for|while|do|switch|case|break|continue|try|catch|finally|throw|new|typeof|instanceof|in|of|class|extends|import|export|default|from|yield)\b/g,
      '<span class="hl-keyword">$1</span>'
    )
    .replace(
      /\b(llmcall|agentcall|gencall|log|store|load|require|console)\b/g,
      '<span class="hl-builtin">$1</span>'
    )
    .replace(/\b(\d+\.?\d*)\b/g, '<span class="hl-number">$1</span>')
    .replace(/\b(true|false|null|undefined|NaN|Infinity)\b/g, '<span class="hl-literal">$1</span>');

  text = text.replace(/\x00T(\d+)\x00/g, (_, i) => tokens[parseInt(i)]);

  return text;
}

watch(
  () => store.currentLine,
  async (line) => {
    if (!line || !codeContainer.value || !isCurrentPlan.value) return;
    await nextTick();
    const lineEl = codeContainer.value.children[line - 1];
    if (lineEl) {
      lineEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
);

watch(
  () => store.codeHistory.length,
  () => {
    if (store.codeHistory.length > 0) {
      selectedAttempt.value = store.codeHistory[store.codeHistory.length - 1].attempt;
    }
  }
);
</script>

<style scoped>
.code-viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-primary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.attempt-select {
  font-size: 11px;
  padding: 2px 6px;
}

.code-area {
  flex: 1;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.6;
}

.code-lines {
  padding: 8px 0;
  min-width: fit-content;
}

.code-line {
  display: flex;
  align-items: stretch;
  cursor: pointer;
  padding-right: 16px;
  position: relative;
  min-height: 21px;
}

.code-line:hover {
  background: rgba(255,255,255,0.02);
}

.code-line:hover .breakpoint-area {
  opacity: 1;
}

.line-active {
  background: rgba(88,166,255,0.12) !important;
  border-left: 3px solid var(--accent-blue);
}

.line-breakpoint {
  background: rgba(248,81,73,0.06);
}

.line-executed {
  opacity: 0.6;
}

.line-gutter {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 8px 0 4px;
  user-select: none;
  flex-shrink: 0;
  min-width: 70px;
}

.breakpoint-area {
  width: 14px;
  height: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 100ms;
}

.line-breakpoint .breakpoint-area {
  opacity: 1;
}

.breakpoint-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent-red);
}

.line-number {
  color: var(--text-muted);
  font-size: 12px;
  text-align: right;
  min-width: 28px;
}

.line-active .line-number {
  color: var(--accent-blue);
  font-weight: 600;
}

.line-content {
  flex: 1;
  white-space: pre;
  padding-right: 20px;
}

.line-indicator-arrow {
  position: absolute;
  left: 0;
  color: var(--accent-blue);
  font-size: 11px;
  line-height: 21px;
}

:deep(.hl-keyword) { color: var(--accent-purple); }
:deep(.hl-string) { color: #a5d6ff; }
:deep(.hl-comment) { color: var(--text-muted); font-style: italic; }
:deep(.hl-builtin) { color: var(--accent-orange); font-weight: 600; }
:deep(.hl-number) { color: var(--accent-green); }
:deep(.hl-literal) { color: var(--accent-blue); }

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  gap: 8px;
}
.empty-icon {
  font-size: 48px;
  margin-bottom: 8px;
}
.empty-state p {
  font-size: 14px;
}
.empty-hint {
  font-size: 12px !important;
  color: var(--text-muted);
}

/* ===== Execution Control Bar ===== */
.exec-bar {
  flex-shrink: 0;
  border-top: 1px solid var(--border-color);
  background: var(--bg-secondary);
}

.exec-bar-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  gap: 12px;
  min-height: 48px;
}

.exec-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
}

.status-icon {
  font-size: 16px;
}

.exec-status.paused { color: var(--accent-yellow); }
.exec-status.running { color: var(--accent-green); }
.exec-status.planning { color: var(--accent-blue); }
.exec-status.deps { color: var(--accent-purple); }
.exec-status.complete { color: var(--accent-green); }
.exec-status.failed { color: var(--accent-red); }
.exec-status.idle { color: var(--text-muted); }

.exec-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.exec-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 16px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  font-size: 13px;
  font-family: var(--font-sans);
  cursor: pointer;
  transition: all 150ms ease;
  white-space: nowrap;
}

.exec-btn:hover {
  background: var(--bg-hover);
}

.exec-btn-step {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: #fff;
}
.exec-btn-step:hover {
  opacity: 0.85;
  background: var(--accent-blue);
}

.exec-btn-continue {
  background: rgba(63,185,80,0.15);
  border-color: var(--accent-green);
  color: var(--accent-green);
}
.exec-btn-continue:hover {
  background: rgba(63,185,80,0.25);
}

.exec-btn-pause {
  background: rgba(210,153,34,0.15);
  border-color: var(--accent-yellow);
  color: var(--accent-yellow);
}
.exec-btn-pause:hover {
  background: rgba(210,153,34,0.25);
}

.exec-btn-stop {
  color: var(--accent-red);
  border-color: transparent;
  background: transparent;
}
.exec-btn-stop:hover {
  background: rgba(248,81,73,0.1);
}

.shortcut {
  font-size: 10px;
  opacity: 0.6;
  padding: 1px 4px;
  background: rgba(255,255,255,0.1);
  border-radius: 3px;
  font-family: var(--font-mono);
}

.spinning {
  display: inline-block;
  animation: spin 1.5s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
