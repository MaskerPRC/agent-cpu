const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { Planner } = require('./planner');
const { Executor } = require('./executor');
const { DependencyManager } = require('./dependency-manager');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

app.use(cors());
app.use(express.json());

// Serve Vue client build
app.use(express.static(path.join(__dirname, '../client/dist')));

// Config API
app.get('/api/config', (req, res) => {
  res.json({
    hasApiKey: !!process.env.OPENAI_API_KEY,
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    models: {
      reasoning: process.env.MODEL_REASONING || '',
      structuring: process.env.MODEL_STRUCTURING || '',
      coding: process.env.MODEL_CODING || '',
    },
    defaultModel: process.env.LLM_MODEL || '',
  });
});

app.post('/api/config', (req, res) => {
  const { apiKey, baseUrl, models, defaultModel } = req.body;
  if (apiKey) process.env.OPENAI_API_KEY = apiKey;
  if (baseUrl) process.env.OPENAI_BASE_URL = baseUrl;
  if (defaultModel !== undefined) process.env.LLM_MODEL = defaultModel;
  if (models) {
    if (models.reasoning) process.env.MODEL_REASONING = models.reasoning;
    if (models.structuring) process.env.MODEL_STRUCTURING = models.structuring;
    if (models.coding) process.env.MODEL_CODING = models.coding;
  }
  res.json({ ok: true });
});

// SPA fallback
app.get('*', (req, res) => {
  const indexPath = path.join(__dirname, '../client/dist/index.html');
  const fs = require('fs');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(200).send('Agent CPU - Please build the client first: cd client && npm run build');
  }
});

io.on('connection', (socket) => {
  console.log(`[Agent CPU] Client connected: ${socket.id}`);

  const planner = new Planner();
  const depManager = new DependencyManager();
  let executor = null;
  let isRunning = false;

  socket.on('task:submit', async (data) => {
    if (isRunning) {
      socket.emit('task:error', { message: '已有任务正在运行' });
      return;
    }

    const { task, debugMode = 'step' } = data;

    // Pre-check: API Key must be configured
    if (!process.env.OPENAI_API_KEY) {
      socket.emit('task:error', { message: '请先配置 API Key（点击右上角 ⚙ 设置按钮）' });
      return;
    }

    isRunning = true;
    let attempt = 0;
    const maxAttempts = data.maxAttempts || 3;
    let lastError = null;
    let lastCode = null;

    socket.emit('task:start', { task, maxAttempts });

    while (attempt < maxAttempts) {
      attempt++;

      try {
        // Phase 1: Planning
        socket.emit('phase:change', { phase: 'planning', attempt, maxAttempts });
        const code = await planner.generatePlan(task, lastError);
        lastCode = code;
        socket.emit('plan:generated', { code, attempt });

        // Phase 2: Dependency Analysis & Installation
        socket.emit('phase:change', { phase: 'dependencies', attempt, maxAttempts });
        const deps = depManager.analyze(code);
        socket.emit('deps:analyzed', { deps });

        if (deps.length > 0) {
          await depManager.install(deps, (progress) => {
            socket.emit('deps:progress', progress);
          });
          socket.emit('deps:installed', { deps });
        }

        // Phase 3: Execution
        socket.emit('phase:change', { phase: 'executing', attempt, maxAttempts });
        executor = new Executor(socket, depManager.getModulePaths());
        executor.setMode(debugMode);
        const result = await executor.execute(code);

        if (result === null) {
          socket.emit('phase:change', { phase: 'stopped', attempt, maxAttempts });
          isRunning = false;
          return;
        }

        const safeResult = executor.serializeVariables();
        socket.emit('exec:complete', { result: safeResult });
        socket.emit('phase:change', { phase: 'complete', attempt, maxAttempts });
        isRunning = false;
        return;
      } catch (error) {
        // Config errors should not trigger retry
        if (error.isConfigError) {
          socket.emit('exec:error', {
            error: { message: error.message },
            attempt,
            maxAttempts,
          });
          socket.emit('phase:change', { phase: 'failed', attempt, maxAttempts });
          socket.emit('task:failed', {
            error: { message: error.message },
            message: error.message,
          });
          isRunning = false;
          return;
        }

        lastError = {
          message: error.message,
          stack: error.stack,
          line: error.line || null,
          code: lastCode,
        };

        socket.emit('exec:error', {
          error: {
            message: error.message,
            line: error.line || null,
            stack: error.stack,
          },
          attempt,
          maxAttempts,
        });

        if (attempt >= maxAttempts) {
          socket.emit('phase:change', { phase: 'failed', attempt, maxAttempts });
          socket.emit('task:failed', {
            error: lastError,
            message: `任务在 ${maxAttempts} 次尝试后失败`,
          });
        } else {
          socket.emit('phase:change', { phase: 'replanning', attempt, maxAttempts });
        }
      }
    }

    isRunning = false;
  });

  // Debug controls
  socket.on('debug:step', () => {
    if (executor) executor.step();
  });

  socket.on('debug:continue', () => {
    if (executor) executor.continueExec();
  });

  socket.on('debug:pause', () => {
    if (executor) executor.pause();
  });

  socket.on('debug:stop', () => {
    if (executor) executor.stop();
    isRunning = false;
  });

  socket.on('debug:mode', (data) => {
    if (executor) executor.setMode(data.mode);
  });

  socket.on('debug:breakpoints', (data) => {
    if (executor) executor.setBreakpoints(data.breakpoints || []);
  });

  socket.on('disconnect', () => {
    console.log(`[Agent CPU] Client disconnected: ${socket.id}`);
    if (executor) executor.stop();
    isRunning = false;
  });
});

const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
  console.log(`\n  ╔══════════════════════════════════════╗`);
  console.log(`  ║     Agent CPU Server Running         ║`);
  console.log(`  ║     http://localhost:${PORT}             ║`);
  console.log(`  ╚══════════════════════════════════════╝\n`);
});
