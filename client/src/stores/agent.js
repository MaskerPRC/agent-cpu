import { defineStore } from 'pinia';
import { io } from 'socket.io-client';

export const useAgentStore = defineStore('agent', {
  state: () => ({
    // Connection
    socket: null,
    connected: false,

    // Config
    config: {
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      hasApiKey: false,
      models: {
        reasoning: 'openai/gpt-5.4',
        structuring: 'google/gemini-2.5-flash',
        coding: 'anthropic/claude-opus-4.6',
      },
      defaultModel: '',
    },

    // Task
    currentTask: '',
    phase: 'idle', // idle | planning | dependencies | executing | replanning | complete | failed | stopped
    attempt: 0,
    maxAttempts: 3,

    // Code plan
    code: '',
    codeHistory: [], // { code, attempt, timestamp }

    // Debug state
    debugMode: 'step', // 'step' | 'run'
    currentLine: 0,
    isPaused: false,
    breakpoints: new Set(),
    variables: {},

    // Dependencies
    dependencies: [], // { name, status }

    // Logs
    logs: [], // { type, message, timestamp }

    // Execution history
    messages: [], // { role: 'user'|'system'|'error', content, timestamp }
  }),

  getters: {
    isRunning: (state) =>
      ['planning', 'dependencies', 'executing', 'replanning'].includes(state.phase),

    phaseLabel: (state) => {
      const labels = {
        idle: '就绪',
        planning: '规划中...',
        dependencies: '安装依赖...',
        executing: '执行中',
        replanning: '重新规划...',
        complete: '完成',
        failed: '失败',
        stopped: '已停止',
      };
      return labels[state.phase] || state.phase;
    },
  },

  actions: {
    connect() {
      const url = window.location.hostname === 'localhost'
        ? `http://localhost:4000`
        : window.location.origin;

      this.socket = io(url, {
        transports: ['websocket', 'polling'],
      });

      this.socket.on('connect', () => {
        this.connected = true;
        this.addLog('system', '已连接到 Agent CPU 服务器');
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        this.addLog('system', '与服务器断开连接');
      });

      // Task lifecycle
      this.socket.on('task:start', (data) => {
        this.maxAttempts = data.maxAttempts;
        this.addLog('system', `开始任务: ${data.task}`);
      });

      this.socket.on('task:error', (data) => {
        this.addLog('error', data.message);
        this.addMessage('error', data.message);
        this.phase = 'idle';
      });

      this.socket.on('task:failed', (data) => {
        this.addLog('error', `任务失败: ${data.message}`);
        this.addMessage('error', `任务在 ${this.maxAttempts} 次尝试后失败: ${data.error?.message}`);
      });

      // Phase changes
      this.socket.on('phase:change', (data) => {
        this.phase = data.phase;
        this.attempt = data.attempt || this.attempt;
        if (data.phase === 'replanning') {
          this.addLog('system', `第 ${data.attempt} 次尝试失败，正在重新规划...`);
        }
      });

      // Plan
      this.socket.on('plan:generated', (data) => {
        this.code = data.code;
        this.codeHistory.push({
          code: data.code,
          attempt: data.attempt,
          timestamp: Date.now(),
        });
        this.addLog('system', `代码规划完成 (第 ${data.attempt} 次尝试)`);
        this.currentLine = 0;
        this.variables = {};
      });

      // Dependencies
      this.socket.on('deps:analyzed', (data) => {
        this.dependencies = data.deps.map((name) => ({ name, status: 'pending' }));
        if (data.deps.length > 0) {
          this.addLog('system', `发现依赖: ${data.deps.join(', ')}`);
        } else {
          this.addLog('system', '无需安装额外依赖');
        }
      });

      this.socket.on('deps:progress', (data) => {
        const dep = this.dependencies.find((d) => d.name === data.dep);
        if (dep) dep.status = data.status;
        if (data.status === 'installed') {
          this.addLog('system', `已安装: ${data.dep}`);
        } else if (data.status === 'failed') {
          this.addLog('error', `安装失败: ${data.dep} - ${data.error}`);
        }
      });

      this.socket.on('deps:installed', () => {
        this.addLog('system', '所有依赖安装完成');
      });

      // Debug events
      this.socket.on('debug:line', (data) => {
        this.currentLine = data.line;
        this.variables = data.variables || {};
        this.isPaused = false;
      });

      this.socket.on('debug:paused', (data) => {
        this.currentLine = data.line;
        this.variables = data.variables || {};
        this.isPaused = true;
      });

      // Execution events
      this.socket.on('exec:log', (data) => {
        this.addLog('output', data.message);
      });

      this.socket.on('exec:complete', (data) => {
        this.addLog('system', '执行完成');
        this.addMessage('system', '任务执行成功完成');
        this.isPaused = false;
      });

      this.socket.on('exec:error', (data) => {
        this.addLog('error', `执行错误 (第 ${data.attempt}/${data.maxAttempts} 次): ${data.error.message}`);
        if (data.error.line) {
          this.currentLine = data.error.line;
        }
      });

      this.socket.on('exec:stopped', () => {
        this.addLog('system', '执行已被用户停止');
        this.isPaused = false;
      });

      // Built-in function events
      this.socket.on('builtin:call', (data) => {
        this.addLog('builtin', `调用 ${data.fn}(${JSON.stringify(data.args).substring(0, 100)})`);
      });

      this.socket.on('builtin:result', (data) => {
        const resultStr = typeof data.result === 'string'
          ? data.result.substring(0, 100)
          : JSON.stringify(data.result).substring(0, 100);
        this.addLog('builtin', `${data.fn} 返回: ${resultStr}...`);
      });

      // Fetch initial config
      this.fetchConfig();
    },

    async fetchConfig() {
      try {
        const res = await fetch('/api/config');
        const data = await res.json();
        this.config.hasApiKey = data.hasApiKey;
        this.config.baseUrl = data.baseUrl || this.config.baseUrl;
        this.config.defaultModel = data.defaultModel || '';
        if (data.models) {
          if (data.models.reasoning) this.config.models.reasoning = data.models.reasoning;
          if (data.models.structuring) this.config.models.structuring = data.models.structuring;
          if (data.models.coding) this.config.models.coding = data.models.coding;
        }
      } catch {
        // Use defaults
      }
    },

    async saveConfig() {
      try {
        const res = await fetch('/api/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey: this.config.apiKey,
            baseUrl: this.config.baseUrl,
            defaultModel: this.config.defaultModel,
            models: this.config.models,
          }),
        });
        const data = await res.json();
        if (data.ok) {
          if (this.config.apiKey) this.config.hasApiKey = true;
          this.addLog('system', '配置已保存');
        } else {
          this.addLog('error', '保存配置失败');
        }
      } catch (err) {
        this.addLog('error', `保存配置失败: ${err.message}`);
      }
    },

    submitTask(task) {
      if (!this.socket || !this.connected) return;

      this.currentTask = task;
      this.code = '';
      this.codeHistory = [];
      this.logs = [];
      this.dependencies = [];
      this.variables = {};
      this.currentLine = 0;
      this.isPaused = false;

      this.addMessage('user', task);

      this.socket.emit('task:submit', {
        task,
        debugMode: this.debugMode,
        maxAttempts: this.maxAttempts,
      });
    },

    // Debug controls
    stepNext() {
      if (this.socket) this.socket.emit('debug:step');
    },

    continueExec() {
      if (this.socket) {
        this.debugMode = 'run';
        this.socket.emit('debug:continue');
      }
    },

    pauseExec() {
      if (this.socket) {
        this.debugMode = 'step';
        this.socket.emit('debug:pause');
      }
    },

    stopExec() {
      if (this.socket) this.socket.emit('debug:stop');
    },

    setDebugMode(mode) {
      this.debugMode = mode;
      if (this.socket) this.socket.emit('debug:mode', { mode });
    },

    toggleBreakpoint(line) {
      if (this.breakpoints.has(line)) {
        this.breakpoints.delete(line);
      } else {
        this.breakpoints.add(line);
      }
      if (this.socket) {
        this.socket.emit('debug:breakpoints', {
          breakpoints: Array.from(this.breakpoints),
        });
      }
    },

    addLog(type, message) {
      this.logs.push({ type, message, timestamp: Date.now() });
    },

    addMessage(role, content) {
      this.messages.push({ role, content, timestamp: Date.now() });
    },

    clearLogs() {
      this.logs = [];
    },
  },
});
