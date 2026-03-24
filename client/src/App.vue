<template>
  <div class="app" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <!-- Header -->
    <header class="app-header">
      <div class="header-left">
        <button class="btn-icon" @click="sidebarCollapsed = !sidebarCollapsed" title="切换侧边栏">
          <span class="icon">☰</span>
        </button>
        <h1 class="app-title">
          <span class="title-icon">🧠</span>
          Agent CPU
        </h1>
        <span class="version">v1.0</span>
      </div>

      <div class="header-center">
        <DebugToolbar />
      </div>

      <div class="header-right">
        <div class="status-indicator" :class="statusClass">
          <span class="status-dot"></span>
          <span class="status-text">{{ store.phaseLabel }}</span>
        </div>
        <div class="attempt-badge" v-if="store.attempt > 0">
          {{ store.attempt }}/{{ store.maxAttempts }}
        </div>
        <button class="btn-icon" @click="showConfig = !showConfig" title="设置">
          <span class="icon">⚙</span>
        </button>
      </div>
    </header>

    <!-- Config Panel -->
    <ConfigPanel v-if="showConfig" @close="showConfig = false" />

    <!-- Main Content -->
    <div class="app-body">
      <!-- Left Sidebar: Chat -->
      <aside class="sidebar" v-show="!sidebarCollapsed">
        <ChatPanel />
      </aside>

      <!-- Center: Code Viewer -->
      <main class="main-panel">
        <CodePlanViewer />
      </main>

      <!-- Right: Variables -->
      <aside class="right-panel">
        <VariableInspector />
      </aside>
    </div>

    <!-- Bottom: Execution Log -->
    <div class="bottom-panel" :style="{ height: bottomHeight + 'px' }">
      <div class="panel-resize-handle" @mousedown="startResizeBottom"></div>
      <ExecutionLog />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useAgentStore } from './stores/agent';
import ChatPanel from './components/ChatPanel.vue';
import CodePlanViewer from './components/CodePlanViewer.vue';
import DebugToolbar from './components/DebugToolbar.vue';
import ExecutionLog from './components/ExecutionLog.vue';
import VariableInspector from './components/VariableInspector.vue';
import ConfigPanel from './components/ConfigPanel.vue';

const store = useAgentStore();
const showConfig = ref(false);
const sidebarCollapsed = ref(false);
const bottomHeight = ref(220);

const statusClass = computed(() => ({
  'status-idle': store.phase === 'idle',
  'status-running': store.isRunning,
  'status-complete': store.phase === 'complete',
  'status-error': store.phase === 'failed',
  'status-stopped': store.phase === 'stopped',
}));

function startResizeBottom(e) {
  const startY = e.clientY;
  const startHeight = bottomHeight.value;
  const onMove = (ev) => {
    bottomHeight.value = Math.max(100, Math.min(600, startHeight - (ev.clientY - startY)));
  };
  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

onMounted(() => {
  store.connect();
});
</script>

<style>
/* ===== Global Reset & Variables ===== */
:root {
  --bg-primary: #0d1117;
  --bg-secondary: #161b22;
  --bg-tertiary: #21262d;
  --bg-hover: #30363d;
  --border-color: #30363d;
  --border-active: #58a6ff;
  --text-primary: #e6edf3;
  --text-secondary: #8b949e;
  --text-muted: #6e7681;
  --accent-blue: #58a6ff;
  --accent-green: #3fb950;
  --accent-yellow: #d29922;
  --accent-red: #f85149;
  --accent-purple: #bc8cff;
  --accent-orange: #f0883e;
  --font-mono: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace;
  --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
  --radius: 6px;
  --radius-lg: 10px;
  --shadow: 0 2px 8px rgba(0,0,0,0.3);
  --transition: 150ms ease;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: var(--font-sans);
  background: var(--bg-primary);
  color: var(--text-primary);
  overflow: hidden;
  height: 100vh;
}

#app {
  height: 100vh;
  display: flex;
  flex-direction: column;
}

/* Scrollbar */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: var(--bg-hover);
  border-radius: 4px;
}
::-webkit-scrollbar-thumb:hover {
  background: var(--text-muted);
}

/* ===== Layout ===== */
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 48px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  z-index: 100;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.header-center {
  flex: 1;
  display: flex;
  justify-content: center;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.app-title {
  font-size: 16px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
}

.title-icon {
  font-size: 20px;
}

.version {
  font-size: 11px;
  color: var(--text-muted);
  padding: 2px 6px;
  background: var(--bg-tertiary);
  border-radius: 10px;
}

.app-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.sidebar {
  width: 320px;
  min-width: 280px;
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  background: var(--bg-secondary);
  flex-shrink: 0;
}

.main-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.right-panel {
  width: 300px;
  min-width: 200px;
  border-left: 1px solid var(--border-color);
  background: var(--bg-secondary);
  flex-shrink: 0;
  overflow: auto;
}

.bottom-panel {
  border-top: 1px solid var(--border-color);
  background: var(--bg-secondary);
  position: relative;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}

.panel-resize-handle {
  height: 4px;
  cursor: ns-resize;
  position: absolute;
  top: -2px;
  left: 0;
  right: 0;
  z-index: 10;
}
.panel-resize-handle:hover {
  background: var(--accent-blue);
}

.sidebar-collapsed .sidebar {
  display: none;
}

/* ===== Buttons ===== */
.btn-icon {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 6px;
  border-radius: var(--radius);
  font-size: 16px;
  line-height: 1;
  transition: var(--transition);
}
.btn-icon:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.btn {
  padding: 6px 14px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius);
  background: var(--bg-tertiary);
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
  transition: var(--transition);
  font-family: var(--font-sans);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.btn:hover {
  background: var(--bg-hover);
  border-color: var(--text-muted);
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-primary {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: #fff;
}
.btn-primary:hover {
  opacity: 0.9;
}
.btn-danger {
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.btn-danger:hover {
  background: rgba(248,81,73,0.15);
}

/* ===== Status ===== */
.status-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 20px;
  background: var(--bg-tertiary);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
}

.status-idle .status-dot { background: var(--text-muted); }
.status-running .status-dot {
  background: var(--accent-blue);
  animation: pulse 1.5s ease-in-out infinite;
}
.status-complete .status-dot { background: var(--accent-green); }
.status-error .status-dot { background: var(--accent-red); }
.status-stopped .status-dot { background: var(--accent-yellow); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.attempt-badge {
  font-size: 11px;
  padding: 2px 8px;
  background: var(--bg-tertiary);
  border-radius: 10px;
  color: var(--text-secondary);
  font-family: var(--font-mono);
}

/* ===== Panel Headers ===== */
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border-color);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.panel-header .icon {
  margin-right: 6px;
}

/* ===== Input ===== */
input[type="text"],
input[type="password"],
textarea {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius);
  color: var(--text-primary);
  padding: 8px 12px;
  font-size: 13px;
  font-family: var(--font-sans);
  outline: none;
  transition: var(--transition);
  width: 100%;
}
input:focus, textarea:focus {
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(88,166,255,0.15);
}

select {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius);
  color: var(--text-primary);
  padding: 6px 10px;
  font-size: 13px;
  outline: none;
}
</style>
