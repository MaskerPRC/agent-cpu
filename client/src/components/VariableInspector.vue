<template>
  <div class="variable-inspector">
    <div class="panel-header">
      <span><span class="icon">🔍</span>变量监视</span>
      <span class="var-count" v-if="varEntries.length > 0">{{ varEntries.length }}</span>
    </div>

    <div class="var-list" v-if="varEntries.length > 0">
      <div
        v-for="([key, value], i) in varEntries"
        :key="key"
        class="var-item"
      >
        <div class="var-header" @click="toggleExpand(key)">
          <span class="var-expand" v-if="isExpandable(value)">
            {{ expanded.has(key) ? '▼' : '▶' }}
          </span>
          <span class="var-expand-placeholder" v-else></span>
          <span class="var-name">{{ key }}</span>
          <span class="var-type">{{ getType(value) }}</span>
          <span class="var-preview" v-if="!isExpandable(value) || !expanded.has(key)">
            {{ formatPreview(value) }}
          </span>
        </div>
        <div class="var-expanded" v-if="expanded.has(key) && isExpandable(value)">
          <pre class="var-json">{{ formatJson(value) }}</pre>
        </div>
      </div>
    </div>

    <div class="empty-state" v-else>
      <div class="empty-icon">📦</div>
      <p>执行期间变量将在此显示</p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
const expanded = ref(new Set());

const varEntries = computed(() => {
  return Object.entries(store.variables || {});
});

function getType(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `Array(${value.length})`;
  if (typeof value === 'object') return 'Object';
  return typeof value;
}

function isExpandable(value) {
  return value !== null && typeof value === 'object';
}

function formatPreview(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') {
    return value.length > 60 ? `"${value.substring(0, 60)}..."` : `"${value}"`;
  }
  if (typeof value === 'object') {
    const str = JSON.stringify(value);
    return str.length > 60 ? str.substring(0, 60) + '...' : str;
  }
  return String(value);
}

function formatJson(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function toggleExpand(key) {
  if (expanded.value.has(key)) {
    expanded.value.delete(key);
  } else {
    expanded.value.add(key);
  }
}
</script>

<style scoped>
.variable-inspector {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.var-count {
  background: var(--accent-blue);
  color: #fff;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 10px;
  font-weight: 600;
}

.var-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
}

.var-item {
  border-bottom: 1px solid var(--border-color);
}

.var-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 12px;
  transition: background var(--transition);
}
.var-header:hover {
  background: var(--bg-hover);
}

.var-expand {
  font-size: 9px;
  color: var(--text-muted);
  width: 12px;
  text-align: center;
  flex-shrink: 0;
}
.var-expand-placeholder {
  width: 12px;
  flex-shrink: 0;
}

.var-name {
  color: var(--accent-blue);
  font-weight: 600;
  flex-shrink: 0;
}

.var-type {
  color: var(--text-muted);
  font-size: 10px;
  flex-shrink: 0;
}

.var-preview {
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}

.var-expanded {
  padding: 0 10px 8px 30px;
}

.var-json {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-primary);
  padding: 8px;
  border-radius: var(--radius);
  overflow-x: auto;
  max-height: 200px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  gap: 8px;
  padding: 20px;
}
.empty-icon {
  font-size: 32px;
}
.empty-state p {
  font-size: 12px;
  text-align: center;
}
</style>
