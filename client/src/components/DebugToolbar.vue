<template>
  <div class="debug-toolbar" :class="{ 'toolbar-active': store.isRunning || store.isPaused }">
    <button
      class="dbg-btn dbg-continue"
      @click="store.continueExec()"
      :disabled="!canContinue"
      title="继续执行 (F5)"
    >
      <span class="dbg-icon">▶</span>
      <span class="dbg-label">继续</span>
    </button>

    <button
      class="dbg-btn dbg-step"
      @click="store.stepNext()"
      :disabled="!canStep"
      title="单步执行 (F10)"
    >
      <span class="dbg-icon">⤵</span>
      <span class="dbg-label">步进</span>
    </button>

    <button
      class="dbg-btn dbg-pause"
      @click="store.pauseExec()"
      :disabled="!canPause"
      title="暂停 (F6)"
    >
      <span class="dbg-icon">⏸</span>
      <span class="dbg-label">暂停</span>
    </button>

    <button
      class="dbg-btn dbg-stop"
      @click="store.stopExec()"
      :disabled="!store.isRunning"
      title="停止 (Shift+F5)"
    >
      <span class="dbg-icon">⏹</span>
      <span class="dbg-label">停止</span>
    </button>

    <div class="separator" v-if="store.currentLine > 0 || store.isPaused"></div>

    <div class="toolbar-status" v-if="store.isPaused">
      <span class="pause-dot"></span>
      <span class="status-text">已暂停 · 行 {{ store.currentLine }}</span>
    </div>
    <div class="toolbar-status running" v-else-if="store.phase === 'executing'">
      <span class="run-dot"></span>
      <span class="status-text">执行中 · 行 {{ store.currentLine }}</span>
    </div>
    <div class="toolbar-status planning" v-else-if="store.phase === 'planning'">
      <span class="plan-dot"></span>
      <span class="status-text">规划中...</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();

const canContinue = computed(() => store.isPaused || (store.isRunning && store.debugMode === 'step'));
const canPause = computed(() => store.isRunning && store.debugMode === 'run' && !store.isPaused);
const canStep = computed(() => store.isPaused);

function onKeydown(e) {
  if (e.key === 'F5' && !e.shiftKey) {
    e.preventDefault();
    if (canContinue.value) store.continueExec();
  } else if (e.key === 'F5' && e.shiftKey) {
    e.preventDefault();
    if (store.isRunning) store.stopExec();
  } else if (e.key === 'F6') {
    e.preventDefault();
    if (canPause.value) store.pauseExec();
  } else if (e.key === 'F10') {
    e.preventDefault();
    if (canStep.value) store.stepNext();
  }
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onUnmounted(() => document.removeEventListener('keydown', onKeydown));
</script>

<style scoped>
.debug-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px 6px;
  background: var(--bg-tertiary);
  border-radius: 8px;
  transition: all 200ms ease;
}

.toolbar-active {
  background: rgba(88,166,255,0.1);
  border: 1px solid rgba(88,166,255,0.2);
}

.dbg-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  border-radius: 5px;
  font-size: 12px;
  transition: all 150ms ease;
  white-space: nowrap;
}

.dbg-icon {
  font-size: 13px;
}

.dbg-label {
  font-size: 12px;
  font-family: var(--font-sans);
}

.dbg-btn:hover:not(:disabled) {
  background: var(--bg-hover);
}
.dbg-continue:hover:not(:disabled) { color: var(--accent-green); }
.dbg-step:hover:not(:disabled) { color: var(--accent-blue); }
.dbg-pause:hover:not(:disabled) { color: var(--accent-yellow); }
.dbg-stop:hover:not(:disabled) { color: var(--accent-red); }

.dbg-btn:disabled {
  opacity: 0.25;
  cursor: not-allowed;
}

.separator {
  width: 1px;
  height: 18px;
  background: var(--border-color);
  margin: 0 6px;
}

.toolbar-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 0 6px;
}

.status-text {
  font-family: var(--font-mono);
  font-size: 11px;
}

.pause-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-yellow);
  animation: pulse 1s ease-in-out infinite;
}

.run-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-green);
  animation: pulse 0.8s ease-in-out infinite;
}

.plan-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-blue);
  animation: pulse 1s ease-in-out infinite;
}

.toolbar-status { color: var(--accent-yellow); }
.toolbar-status.running { color: var(--accent-green); }
.toolbar-status.planning { color: var(--accent-blue); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
</style>
