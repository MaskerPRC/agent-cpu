<template>
  <div class="execution-log">
    <div class="panel-header">
      <span><span class="icon">📋</span>执行日志</span>
      <div class="header-actions">
        <div class="filter-group">
          <button
            v-for="f in filters"
            :key="f.key"
            class="filter-btn"
            :class="{ active: activeFilters.has(f.key) }"
            @click="toggleFilter(f.key)"
            :title="f.label"
          >
            {{ f.icon }}
          </button>
        </div>
        <button class="btn-icon" @click="store.clearLogs()" title="清空日志">
          <span class="icon">🗑</span>
        </button>
      </div>
    </div>

    <div class="log-list" ref="logList">
      <div
        v-for="(log, i) in filteredLogs"
        :key="i"
        class="log-entry"
        :class="'log-' + log.type"
      >
        <span class="log-time">{{ formatTime(log.timestamp) }}</span>
        <span class="log-badge" :class="'badge-' + log.type">{{ badgeText(log.type) }}</span>
        <span class="log-message">{{ log.message }}</span>
      </div>

      <div class="log-empty" v-if="filteredLogs.length === 0">
        暂无日志
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
const logList = ref(null);

const filters = [
  { key: 'system', icon: '⚙', label: '系统' },
  { key: 'output', icon: '📤', label: '输出' },
  { key: 'builtin', icon: '🔧', label: '内建函数' },
  { key: 'error', icon: '❌', label: '错误' },
];

const activeFilters = ref(new Set(['system', 'output', 'builtin', 'error']));

function toggleFilter(key) {
  if (activeFilters.value.has(key)) {
    activeFilters.value.delete(key);
  } else {
    activeFilters.value.add(key);
  }
}

const filteredLogs = computed(() => {
  return store.logs.filter((log) => activeFilters.value.has(log.type));
});

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

function badgeText(type) {
  const map = { system: 'SYS', output: 'OUT', builtin: 'API', error: 'ERR' };
  return map[type] || type.toUpperCase();
}

watch(
  () => store.logs.length,
  async () => {
    await nextTick();
    if (logList.value) {
      logList.value.scrollTop = logList.value.scrollHeight;
    }
  }
);
</script>

<style scoped>
.execution-log {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-group {
  display: flex;
  gap: 2px;
}

.filter-btn {
  background: none;
  border: 1px solid transparent;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 12px;
  opacity: 0.5;
  transition: var(--transition);
}
.filter-btn.active {
  opacity: 1;
  color: var(--text-primary);
  border-color: var(--border-color);
}
.filter-btn:hover {
  opacity: 0.8;
}

.log-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
  font-family: var(--font-mono);
  font-size: 12px;
}

.log-entry {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 12px;
  line-height: 1.5;
}

.log-entry:hover {
  background: rgba(255,255,255,0.02);
}

.log-time {
  color: var(--text-muted);
  font-size: 11px;
  flex-shrink: 0;
  min-width: 85px;
}

.log-badge {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  font-weight: 600;
  flex-shrink: 0;
  min-width: 32px;
  text-align: center;
}

.badge-system { background: var(--bg-hover); color: var(--text-secondary); }
.badge-output { background: rgba(63,185,80,0.15); color: var(--accent-green); }
.badge-builtin { background: rgba(188,140,255,0.15); color: var(--accent-purple); }
.badge-error { background: rgba(248,81,73,0.15); color: var(--accent-red); }

.log-message {
  color: var(--text-primary);
  word-break: break-word;
  white-space: pre-wrap;
}

.log-error .log-message { color: var(--accent-red); }
.log-builtin .log-message { color: var(--accent-purple); }
.log-output .log-message { color: var(--accent-green); }

.log-empty {
  text-align: center;
  color: var(--text-muted);
  padding: 20px;
  font-family: var(--font-sans);
}
</style>
