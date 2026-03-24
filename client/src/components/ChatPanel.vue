<template>
  <div class="chat-panel">
    <div class="panel-header">
      <span><span class="icon">💬</span>任务面板</span>
    </div>

    <!-- Messages -->
    <div class="messages" ref="messagesRef">
      <div class="welcome" v-if="store.messages.length === 0">
        <div class="welcome-icon">🧠</div>
        <h3>Agent CPU</h3>
        <p>代码即规划的 AI Agent 框架</p>
        <div class="welcome-features">
          <div class="feature">
            <span class="feature-icon">📝</span>
            <span>JS 代码规划</span>
          </div>
          <div class="feature">
            <span class="feature-icon">🔧</span>
            <span>自动依赖安装</span>
          </div>
          <div class="feature">
            <span class="feature-icon">🐛</span>
            <span>步进调试</span>
          </div>
          <div class="feature">
            <span class="feature-icon">🔄</span>
            <span>错误重规划</span>
          </div>
        </div>
      </div>

      <div
        v-for="(msg, i) in store.messages"
        :key="i"
        class="message"
        :class="'message-' + msg.role"
      >
        <div class="message-avatar">
          {{ msg.role === 'user' ? '👤' : msg.role === 'error' ? '❌' : '🤖' }}
        </div>
        <div class="message-body">
          <div class="message-role">
            {{ msg.role === 'user' ? '用户' : msg.role === 'error' ? '错误' : '系统' }}
          </div>
          <div class="message-content">{{ msg.content }}</div>
        </div>
      </div>
    </div>

    <!-- Input -->
    <div class="input-area">
      <div class="input-row">
        <textarea
          v-model="taskInput"
          @keydown.enter.exact.prevent="submitTask"
          placeholder="描述你的任务..."
          rows="3"
          :disabled="store.isRunning"
        ></textarea>
      </div>
      <div class="input-actions">
        <div class="mode-toggle">
          <button
            class="btn btn-sm"
            :class="{ active: store.debugMode === 'step' }"
            @click="store.setDebugMode('step')"
            title="步进模式 - 逐行执行"
          >
            🐛 步进
          </button>
          <button
            class="btn btn-sm"
            :class="{ active: store.debugMode === 'run' }"
            @click="store.setDebugMode('run')"
            title="运行模式 - 自动执行"
          >
            ▶ 运行
          </button>
        </div>
        <button
          class="btn btn-primary"
          @click="submitTask"
          :disabled="!taskInput.trim() || store.isRunning || !store.connected"
        >
          发送 ↵
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
const taskInput = ref('');
const messagesRef = ref(null);

function submitTask() {
  const task = taskInput.value.trim();
  if (!task || store.isRunning) return;
  store.submitTask(task);
  taskInput.value = '';
}

watch(
  () => store.messages.length,
  async () => {
    await nextTick();
    if (messagesRef.value) {
      messagesRef.value.scrollTop = messagesRef.value.scrollHeight;
    }
  }
);
</script>

<style scoped>
.chat-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.welcome {
  text-align: center;
  padding: 30px 20px;
  color: var(--text-secondary);
}
.welcome-icon {
  font-size: 48px;
  margin-bottom: 12px;
}
.welcome h3 {
  font-size: 18px;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.welcome p {
  font-size: 13px;
  margin-bottom: 20px;
}
.welcome-features {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  text-align: left;
}
.feature {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--bg-tertiary);
  border-radius: var(--radius);
  font-size: 12px;
}
.feature-icon {
  font-size: 14px;
}

.message {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
  padding: 10px;
  border-radius: var(--radius);
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
}
.message-error {
  border-color: rgba(248,81,73,0.3);
  background: rgba(248,81,73,0.05);
}
.message-avatar {
  font-size: 18px;
  flex-shrink: 0;
}
.message-body {
  flex: 1;
  min-width: 0;
}
.message-role {
  font-size: 11px;
  color: var(--text-muted);
  text-transform: uppercase;
  margin-bottom: 4px;
  font-weight: 600;
}
.message-content {
  font-size: 13px;
  line-height: 1.5;
  word-break: break-word;
  white-space: pre-wrap;
}

.input-area {
  padding: 12px;
  border-top: 1px solid var(--border-color);
}

.input-row textarea {
  resize: none;
  font-size: 13px;
  line-height: 1.5;
}

.input-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
}

.mode-toggle {
  display: flex;
  gap: 4px;
}

.btn-sm {
  padding: 4px 10px;
  font-size: 12px;
}

.btn-sm.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: #fff;
}
</style>
