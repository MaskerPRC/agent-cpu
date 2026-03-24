const OpenAI = require('openai');

/**
 * Resolve model name from role or explicit model option.
 * Role mapping:
 *   reasoning    → MODEL_REASONING (complex thinking, logic, analysis)
 *   structuring  → MODEL_STRUCTURING (data format conversion, JSON)
 *   coding       → MODEL_CODING (code generation)
 */
function resolveModel(options = {}) {
  if (options.model) return options.model;

  const roleMap = {
    reasoning: process.env.MODEL_REASONING,
    structuring: process.env.MODEL_STRUCTURING,
    coding: process.env.MODEL_CODING,
  };

  if (options.role && roleMap[options.role]) {
    return roleMap[options.role];
  }

  return process.env.LLM_MODEL || process.env.MODEL_CODING || 'gpt-4';
}

function createBuiltins(socket) {
  let openaiClient = null;
  let cachedKey = null;
  let cachedBaseUrl = null;
  const kvStore = new Map();

  function getOpenAIClient() {
    const apiKey = process.env.OPENAI_API_KEY;
    const baseURL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';

    if (!apiKey) {
      throw new Error('API Key 未配置，请在设置中配置后重试');
    }

    if (!openaiClient || cachedKey !== apiKey || cachedBaseUrl !== baseURL) {
      openaiClient = new OpenAI({ apiKey, baseURL });
      cachedKey = apiKey;
      cachedBaseUrl = baseURL;
    }

    return openaiClient;
  }

  const builtins = {
    /**
     * llmcall - 调用大语言模型
     * @param {string} prompt
     * @param {object} options - { role, model, temperature, systemPrompt, maxTokens, json }
     *   role: 'reasoning' | 'structuring' | 'coding' — 按角色选择模型
     */
    llmcall: async (prompt, options = {}) => {
      const client = getOpenAIClient();
      const model = resolveModel(options);

      socket.emit('builtin:call', {
        fn: 'llmcall',
        args: {
          prompt: prompt.substring(0, 200),
          model,
          role: options.role || null,
        },
      });

      const messages = [];
      if (options.systemPrompt) {
        messages.push({ role: 'system', content: options.systemPrompt });
      }
      messages.push({ role: 'user', content: prompt });

      const createParams = {
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens || 4096,
      };

      if (options.json) {
        createParams.response_format = { type: 'json_object' };
      }

      const response = await client.chat.completions.create(createParams);
      let result = response.choices[0].message.content;

      if (options.json) {
        try {
          result = JSON.parse(result);
        } catch {
          // keep as string if parse fails
        }
      }

      socket.emit('builtin:result', {
        fn: 'llmcall',
        model,
        role: options.role || null,
        result: typeof result === 'string' ? result.substring(0, 300) : result,
      });

      return result;
    },

    /**
     * agentcall - 委托子任务给另一个 agent
     */
    agentcall: async (task, options = {}) => {
      const client = getOpenAIClient();
      const model = resolveModel(options);

      socket.emit('builtin:call', { fn: 'agentcall', args: { task, model } });

      const response = await client.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are a helpful assistant. Complete the given task and return your result as a JSON object with a "result" field. Always respond with valid JSON.',
          },
          { role: 'user', content: task },
        ],
        temperature: 0.7,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
      });

      let result;
      try {
        result = JSON.parse(response.choices[0].message.content);
      } catch {
        result = { result: response.choices[0].message.content };
      }

      socket.emit('builtin:result', { fn: 'agentcall', model, result });
      return result.result !== undefined ? result.result : result;
    },

    /**
     * gencall - 多模态生成
     */
    gencall: async (prompt, options = {}) => {
      const type = options.type || 'image';
      socket.emit('builtin:call', { fn: 'gencall', args: { prompt, type } });

      const client = getOpenAIClient();

      if (type === 'image') {
        const response = await client.images.generate({
          model: options.model || 'dall-e-3',
          prompt,
          n: 1,
          size: options.size || '1024x1024',
          quality: options.quality || 'standard',
        });

        const result = { url: response.data[0].url, type: 'image' };
        socket.emit('builtin:result', { fn: 'gencall', result });
        return result;
      }

      throw new Error(`gencall: unsupported type "${type}", currently supports: image`);
    },

    log: (...args) => {
      const message = args
        .map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)))
        .join(' ');
      socket.emit('exec:log', { message, timestamp: Date.now() });
    },

    store: (key, value) => {
      kvStore.set(key, value);
      socket.emit('builtin:store', { key, value });
    },

    load: (key) => {
      return kvStore.get(key);
    },
  };

  return builtins;
}

module.exports = { createBuiltins };
