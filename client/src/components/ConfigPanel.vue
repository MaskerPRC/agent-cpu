<template>
  <div class="config-overlay" @click.self="$emit('close')">
    <div class="config-panel">
      <div class="config-header">
        <h3>⚙ 设置</h3>
        <button class="btn-icon" @click="$emit('close')">✕</button>
      </div>

      <div class="config-body">
        <!-- API Connection -->
        <div class="config-section">
          <div class="section-title">🔗 API 连接</div>

          <div class="config-group">
            <label>API Key</label>
            <input
              type="password"
              v-model="local.apiKey"
              placeholder="sk-..."
            />
            <span class="config-hint ok" v-if="store.config.hasApiKey">
              ✓ 已配置（输入新值可覆盖）
            </span>
          </div>

          <div class="config-group">
            <label>API Base URL</label>
            <input
              type="text"
              v-model="local.baseUrl"
              placeholder="https://api.openai.com/v1"
            />
            <span class="config-hint">所有模型共享此 API 端点（需支持 OpenAI 兼容格式）</span>
          </div>
        </div>

        <!-- Model Roles -->
        <div class="config-section">
          <div class="section-title">🧠 模型角色配置</div>
          <p class="section-desc">为不同任务类型指定最合适的模型，生成的代码可通过 <code>role</code> 参数选择对应模型</p>

          <div class="model-card">
            <div class="model-card-header">
              <span class="model-role-icon">💡</span>
              <div>
                <div class="model-role-name">reasoning <span class="role-tag">推理/思考</span></div>
                <div class="model-role-desc">复杂问题分析、逻辑推理、创意写作、多步推理</div>
              </div>
            </div>
            <input
              type="text"
              v-model="local.models.reasoning"
              placeholder="openai/gpt-5.4"
            />
            <span class="model-usage">
              <code>llmcall("...", { role: "reasoning" })</code>
            </span>
          </div>

          <div class="model-card">
            <div class="model-card-header">
              <span class="model-role-icon">📐</span>
              <div>
                <div class="model-role-name">structuring <span class="role-tag">结构化</span></div>
                <div class="model-role-desc">文本→JSON、数据格式转换、信息提取、严格格式输出</div>
              </div>
            </div>
            <input
              type="text"
              v-model="local.models.structuring"
              placeholder="google/gemini-2.5-flash"
            />
            <span class="model-usage">
              <code>llmcall("...", { role: "structuring", json: true })</code>
            </span>
          </div>

          <div class="model-card">
            <div class="model-card-header">
              <span class="model-role-icon">🔧</span>
              <div>
                <div class="model-role-name">coding <span class="role-tag">代码/规划</span></div>
                <div class="model-role-desc">代码生成、调试修复、技术实现 — 也用于代码规划阶段</div>
              </div>
            </div>
            <input
              type="text"
              v-model="local.models.coding"
              placeholder="anthropic/claude-opus-4.6"
            />
            <span class="model-usage">
              <code>llmcall("...", { role: "coding" })</code> · 也用于 Planner
            </span>
          </div>
        </div>

        <!-- Other -->
        <div class="config-section">
          <div class="section-title">⚡ 其他</div>

          <div class="config-group">
            <label>最大重试次数</label>
            <input
              type="number"
              v-model.number="store.maxAttempts"
              min="1"
              max="10"
              style="width: 80px;"
            />
          </div>
        </div>
      </div>

      <div class="config-footer">
        <button class="btn" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" @click="save">保存配置</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive } from 'vue';
import { useAgentStore } from '../stores/agent';

const emit = defineEmits(['close']);
const store = useAgentStore();

const local = reactive({
  apiKey: '',
  baseUrl: store.config.baseUrl,
  models: {
    reasoning: store.config.models.reasoning,
    structuring: store.config.models.structuring,
    coding: store.config.models.coding,
  },
});

async function save() {
  if (local.apiKey) store.config.apiKey = local.apiKey;
  store.config.baseUrl = local.baseUrl;
  store.config.models.reasoning = local.models.reasoning;
  store.config.models.structuring = local.models.structuring;
  store.config.models.coding = local.models.coding;
  await store.saveConfig();
  emit('close');
}
</script>

<style scoped>
.config-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.config-panel {
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  width: 560px;
  max-width: 95vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow);
}

.config-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}
.config-header h3 {
  font-size: 15px;
}

.config-body {
  padding: 16px 20px;
  overflow-y: auto;
  flex: 1;
}

.config-section {
  margin-bottom: 20px;
}

.section-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.section-desc {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 12px;
  line-height: 1.5;
}
.section-desc code {
  background: var(--bg-tertiary);
  padding: 1px 5px;
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--accent-blue);
}

.config-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 12px;
}

.config-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.config-hint {
  font-size: 11px;
  color: var(--text-muted);
}
.config-hint.ok {
  color: var(--accent-green);
}

/* Model Cards */
.model-card {
  padding: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius);
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.model-card-header {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.model-role-icon {
  font-size: 20px;
  flex-shrink: 0;
  margin-top: 2px;
}

.model-role-name {
  font-size: 13px;
  font-weight: 700;
  font-family: var(--font-mono);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 8px;
}

.role-tag {
  font-size: 10px;
  font-weight: 600;
  font-family: var(--font-sans);
  padding: 2px 7px;
  border-radius: 10px;
  background: rgba(88,166,255,0.12);
  color: var(--accent-blue);
}

.model-role-desc {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
  line-height: 1.4;
}

.model-card input {
  font-family: var(--font-mono);
  font-size: 13px;
}

.model-usage {
  font-size: 11px;
  color: var(--text-muted);
}
.model-usage code {
  background: var(--bg-tertiary);
  padding: 2px 6px;
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--accent-purple);
}

.config-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid var(--border-color);
  flex-shrink: 0;
}
</style>
