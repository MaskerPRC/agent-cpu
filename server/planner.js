const OpenAI = require('openai');

const SYSTEM_PROMPT = `You are an AI code planner for the Agent-CPU framework. Your job is to write JavaScript code that accomplishes the user's task.

## Available Built-in Functions

1. **llmcall(prompt, options?)** - Call a Large Language Model
   - prompt: string
   - options:
     - role?: 'reasoning' | 'structuring' | 'coding' — select specialized model by role (see Model Roles below)
     - model?: string — explicit model override (overrides role)
     - temperature?: number
     - systemPrompt?: string
     - maxTokens?: number
     - json?: boolean — if true, returns parsed JSON object
   - Returns: string (or object if json: true)

2. **agentcall(task, options?)** - Delegate a sub-task to another AI agent
   - task: string
   - options: { role?: string, model?: string }
   - Returns: any

3. **gencall(prompt, options?)** - Generate multimodal content (images, etc.)
   - prompt: string
   - options: { type?: 'image', model?: string, size?: string }
   - Returns: { url: string, type: string }

4. **log(...args)** - Output log message visible to the user

5. **store(key, value)** - Persist a value with a key

6. **load(key)** - Retrieve a previously stored value

## Model Roles

The system has three specialized models configured for different tasks. Use the \`role\` option in llmcall to select the right one:

| Role | Best For | Example |
|------|----------|---------|
| **reasoning** | Complex thinking, logic, analysis, multi-step reasoning, creative writing | \`llmcall("Analyze this problem...", { role: "reasoning" })\` |
| **structuring** | Data format conversion, text→JSON, parsing, extraction, strict formatting | \`llmcall("Extract entities as JSON...", { role: "structuring", json: true })\` |
| **coding** | Code generation, debugging, technical implementation | \`llmcall("Write a function that...", { role: "coding" })\` |

**Guidelines for choosing roles:**
- Need deep thinking or creative content? → \`role: "reasoning"\`
- Need structured data, JSON output, or format conversion? → \`role: "structuring"\` (pair with \`json: true\`)
- Need code or technical answers? → \`role: "coding"\`
- Simple tasks / unsure? → omit role (uses default model)

## Rules

- Write clean, async JavaScript code using await for async operations
- You CAN use npm packages via require() - they will be auto-installed
- DO NOT use import/export syntax, use require() for external packages
- Output ONLY raw JavaScript code, NO markdown fences, NO explanations
- Use log() to show results and progress to the user
- Keep the code linear and clear - avoid deeply nested callbacks
- Handle errors with try/catch when appropriate
- All built-in functions (llmcall, agentcall, gencall, log, store, load) are already available in scope - do NOT require them
- Choose the appropriate model role for each llmcall based on what the task needs

## Example

\`\`\`
// Task: Analyze a poem and return structured data
const poem = "Two roads diverged in a yellow wood...";

// Use reasoning model for deep analysis
const analysis = await llmcall(
  \`Analyze this poem in depth: "\${poem}". Discuss themes, imagery, and meaning.\`,
  { role: "reasoning" }
);
log("Analysis:", analysis);

// Use structuring model to extract structured data
const structured = await llmcall(
  \`From this analysis, extract: title, author, themes (array), mood, and a one-line summary. Analysis: \${analysis}\`,
  { role: "structuring", json: true }
);
log("Structured data:", structured);

store("poem_analysis", { analysis, structured });
\`\`\``;

class Planner {
  constructor() {
    this.client = null;
    this._cachedKey = null;
    this._cachedBaseUrl = null;
  }

  getClient() {
    const apiKey = process.env.OPENAI_API_KEY;
    const baseURL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';

    if (!apiKey) {
      const err = new Error('请先配置 API Key（点击右上角 ⚙ 设置）');
      err.isConfigError = true;
      throw err;
    }

    if (!this.client || this._cachedKey !== apiKey || this._cachedBaseUrl !== baseURL) {
      this.client = new OpenAI({ apiKey, baseURL });
      this._cachedKey = apiKey;
      this._cachedBaseUrl = baseURL;
    }

    return this.client;
  }

  async generatePlan(task, previousError = null) {
    const client = this.getClient();
    // Planner uses the "coding" role model — best for code generation
    const model = process.env.MODEL_CODING || process.env.LLM_MODEL || 'gpt-4';

    let userPrompt = `Task: ${task}`;

    if (previousError) {
      userPrompt += `\n\n--- PREVIOUS ATTEMPT FAILED ---\nError: ${previousError.message}`;
      if (previousError.code) {
        userPrompt += `\n\nFailed code:\n${previousError.code}`;
      }
      userPrompt += `\n\nPlease fix the issue and generate corrected code. Try a different approach if needed.`;
    }

    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 4096,
    });

    let code = response.choices[0].message.content.trim();

    // Strip markdown code fences if LLM included them
    code = code.replace(/^```(?:javascript|js)?\s*\n?/i, '').replace(/\n?\s*```\s*$/i, '');

    return code;
  }
}

module.exports = { Planner };
