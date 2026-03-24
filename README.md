# Agent CPU

**代码即规划** 的 AI Agent 执行框架，支持步进调试。

与传统 ReAct 架构不同，Agent CPU 使用 JavaScript 代码作为 Agent 的规划方案。LLM 生成可执行的 JS 代码来完成任务，框架自动安装依赖、执行代码、捕获错误并重新规划。

## 架构

```
用户需求 → LLM 代码规划 → 依赖分析/安装 → 沙箱执行 → 完成
                ↑                              |
                └──── 错误反馈 + 重新规划 ←────┘
```

## 内建函数

| 函数 | 说明 |
|------|------|
| `llmcall(prompt, options?)` | 调用大语言模型 |
| `agentcall(task, options?)` | 委托子任务给另一个 Agent |
| `gencall(prompt, options?)` | 多模态生成（图片等） |
| `log(...args)` | 输出日志到 UI |
| `store(key, value)` | 持久化键值存储 |
| `load(key)` | 读取存储的值 |

## 快速开始

```bash
# 安装所有依赖
npm run install:all

# 配置环境变量
cp .env.example .env
# 编辑 .env，填入你的 API Key

# 启动服务器（生产模式）
npm run dev

# 或者开发模式（前后端分离热更新）
# 终端1: npm run dev
# 终端2: cd client && npm run dev
```

访问 http://localhost:4000（生产模式）或 http://localhost:5173（开发模式）

## 调试功能

- **步进执行** (F10) — 逐行执行代码
- **继续执行** (F5) — 运行到下一个断点
- **暂停** (F6) — 暂停执行
- **停止** (Shift+F5) — 终止执行
- **断点** — 点击行号区域设置/取消断点
- **变量监视** — 实时查看变量状态

## 技术栈

- **前端**: Vue 3 + Pinia + Socket.io Client
- **后端**: Node.js + Express + Socket.io
- **代码插桩**: Acorn AST 解析
- **LLM**: OpenAI 兼容 API
