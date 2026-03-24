const vm = require('vm');
const acorn = require('acorn');
const walk = require('acorn-walk');
const { createBuiltins } = require('./builtins');

class Executor {
  constructor(socket, modulePaths = []) {
    this.socket = socket;
    this.modulePaths = modulePaths;
    this.mode = 'step'; // 'step' | 'run'
    this.breakpoints = new Set();
    this.stopped = false;
    this.paused = false;
    this.stepResolve = null;
    this.variables = {};
    this.currentLine = 0;
  }

  step() {
    if (this.stepResolve) {
      const resolve = this.stepResolve;
      this.stepResolve = null;
      resolve('step');
    }
  }

  continueExec() {
    this.mode = 'run';
    if (this.stepResolve) {
      const resolve = this.stepResolve;
      this.stepResolve = null;
      resolve('continue');
    }
  }

  pause() {
    this.mode = 'step';
    this.paused = true;
  }

  stop() {
    this.stopped = true;
    if (this.stepResolve) {
      const resolve = this.stepResolve;
      this.stepResolve = null;
      resolve('stop');
    }
  }

  setMode(mode) {
    this.mode = mode;
  }

  setBreakpoints(breakpoints) {
    this.breakpoints = new Set(breakpoints);
  }

  serializeVariables() {
    const safe = {};
    for (const [key, val] of Object.entries(this.variables)) {
      try {
        const seen = new WeakSet();
        safe[key] = JSON.parse(
          JSON.stringify(val, (k, v) => {
            if (typeof v === 'function') return '[Function]';
            if (typeof v === 'symbol') return v.toString();
            if (v instanceof Error) return { __error: true, message: v.message };
            if (typeof v === 'bigint') return v.toString() + 'n';
            if (v !== null && typeof v === 'object') {
              if (seen.has(v)) return '[Circular]';
              seen.add(v);
            }
            return v;
          })
        );
      } catch {
        safe[key] = '[Unserializable]';
      }
    }
    return safe;
  }

  async waitForDebugCommand(lineNum, code) {
    if (this.stopped) throw new StopSignal();

    this.currentLine = lineNum;
    const safeVars = this.serializeVariables();

    this.socket.emit('debug:line', {
      line: lineNum,
      code,
      variables: safeVars,
    });

    const shouldPause =
      this.mode === 'step' || this.breakpoints.has(lineNum) || this.paused;

    if (shouldPause) {
      this.paused = false;
      this.socket.emit('debug:paused', { line: lineNum, variables: safeVars });

      return new Promise((resolve) => {
        this.stepResolve = resolve;
      });
    }

    // In run mode, yield to allow UI updates
    return new Promise((r) => setTimeout(r, 30));
  }

  /**
   * AST-based code instrumentation for step debugging.
   * Uses acorn to parse the code and correctly identifies statement boundaries,
   * so multi-line statements (function calls, object literals, etc.) are never broken.
   */
  instrumentCode(code) {
    let ast;
    try {
      ast = acorn.parse(code, {
        ecmaVersion: 2022,
        sourceType: 'script',
        allowAwaitOutsideFunction: true,
        locations: true,
      });
    } catch (e) {
      throw new Error(`代码解析错误 (line ${e.loc?.line}): ${e.message}`);
    }

    // Helper: extract variable names from a declaration/assignment statement
    function extractVarNames(stmt) {
      const names = [];
      if (stmt.type === 'VariableDeclaration') {
        for (const decl of stmt.declarations) {
          collectFromPattern(decl.id, names);
        }
      } else if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'AssignmentExpression') {
        collectFromPattern(stmt.expression.left, names);
      }
      return names;
    }

    function collectFromPattern(node, names) {
      if (!node) return;
      if (node.type === 'Identifier') {
        names.push(node.name);
      } else if (node.type === 'ObjectPattern') {
        for (const prop of node.properties) {
          collectFromPattern(prop.value || prop.key, names);
        }
      } else if (node.type === 'ArrayPattern') {
        for (const el of node.elements) {
          if (el) collectFromPattern(el, names);
        }
      }
    }

    // Build a __track expression for specific variable names only
    function buildTrackExpr(varNames) {
      if (varNames.length === 0) return '';
      return `\n__track({${varNames.map((v) => `'${v}': ${v}`).join(', ')}});`;
    }

    // Collect all insertion points
    const insertions = []; // { offset, type: 'step'|'track', line?, preview?, trackCode? }

    function escapePreview(str) {
      return str
        .replace(/\\/g, '\\\\')
        .replace(/`/g, '\\`')
        .replace(/\$/g, '\\$');
    }

    function addStepBefore(stmt) {
      const raw = code.substring(stmt.start, Math.min(stmt.end, stmt.start + 120));
      const preview = escapePreview(raw.split('\n')[0].trimStart());
      insertions.push({
        offset: stmt.start,
        type: 'step',
        line: stmt.loc.start.line,
        preview,
      });
    }

    function walkBody(stmts) {
      for (const stmt of stmts) {
        addStepBefore(stmt);

        // Insert __track ONLY for the variables declared in THIS statement
        const varNames = extractVarNames(stmt);
        if (varNames.length > 0) {
          insertions.push({
            offset: stmt.end,
            type: 'track',
            trackCode: buildTrackExpr(varNames),
          });
        }

        recurseCompound(stmt);
      }
    }

    function recurseCompound(stmt) {
      switch (stmt.type) {
        case 'BlockStatement':
          walkBody(stmt.body);
          break;
        case 'IfStatement':
          recurseCompound(stmt.consequent);
          if (stmt.alternate) recurseCompound(stmt.alternate);
          break;
        case 'ForStatement':
        case 'ForInStatement':
        case 'ForOfStatement':
        case 'WhileStatement':
        case 'DoWhileStatement':
          recurseCompound(stmt.body);
          break;
        case 'TryStatement':
          recurseCompound(stmt.block);
          if (stmt.handler) recurseCompound(stmt.handler.body);
          if (stmt.finalizer) recurseCompound(stmt.finalizer);
          break;
        case 'SwitchStatement':
          for (const c of stmt.cases) {
            walkBody(c.consequent);
          }
          break;
        case 'LabeledStatement':
          addStepBefore(stmt.body);
          recurseCompound(stmt.body);
          break;
      }
    }

    walkBody(ast.body);

    // Sort descending by offset so inserting from end doesn't shift earlier offsets
    insertions.sort((a, b) => b.offset - a.offset);

    let result = code;
    for (const ins of insertions) {
      if (ins.type === 'step') {
        const snippet = `await __step(${ins.line}, \`${ins.preview}\`);\n`;
        result = result.substring(0, ins.offset) + snippet + result.substring(ins.offset);
      } else if (ins.type === 'track' && ins.trackCode) {
        result = result.substring(0, ins.offset) + ins.trackCode + result.substring(ins.offset);
      }
    }

    return result;
  }

  async execute(code) {
    this.stopped = false;
    this.paused = false;
    this.variables = {};

    const instrumentedCode = this.instrumentCode(code);
    const executor = this;
    const __vars = {};

    const __step = async (lineNum, lineCode) => {
      if (executor.stopped) throw new StopSignal();
      const result = await executor.waitForDebugCommand(lineNum, lineCode);
      if (result === 'stop' || executor.stopped) throw new StopSignal();
    };

    const __track = (vars) => {
      for (const [k, v] of Object.entries(vars)) {
        if (v !== undefined) {
          __vars[k] = v;
          executor.variables[k] = v;
        }
      }
    };

    const builtins = createBuiltins(this.socket);

    const sandbox = {
      __step,
      __track,
      __vars,
      ...builtins,
      require: (moduleName) => {
        // Try resolving from sandbox deps first, then system
        for (const basePath of this.modulePaths) {
          try {
            const resolved = require.resolve(moduleName, { paths: [basePath] });
            return require(resolved);
          } catch {
            continue;
          }
        }
        return require(moduleName);
      },
      console: {
        log: (...args) => builtins.log(...args),
        error: (...args) => builtins.log('[ERROR]', ...args),
        warn: (...args) => builtins.log('[WARN]', ...args),
        info: (...args) => builtins.log('[INFO]', ...args),
      },
      setTimeout,
      setInterval,
      clearTimeout,
      clearInterval,
      Buffer,
      URL,
      URLSearchParams,
      JSON,
      Math,
      Date,
      RegExp,
      Array,
      Object,
      String,
      Number,
      Boolean,
      Map,
      Set,
      WeakMap,
      WeakSet,
      Promise,
      Error,
      TypeError,
      RangeError,
      SyntaxError,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      encodeURIComponent,
      decodeURIComponent,
      encodeURI,
      decodeURI,
      Intl,
      Symbol,
      Proxy,
      Reflect,
      BigInt,
      ArrayBuffer,
      SharedArrayBuffer,
      DataView,
      Float32Array,
      Float64Array,
      Int8Array,
      Int16Array,
      Int32Array,
      Uint8Array,
      Uint16Array,
      Uint32Array,
      Uint8ClampedArray,
      TextEncoder,
      TextDecoder,
      AbortController,
      AbortSignal,
      atob: typeof atob !== 'undefined' ? atob : undefined,
      btoa: typeof btoa !== 'undefined' ? btoa : undefined,
      fetch: typeof fetch !== 'undefined' ? fetch : undefined,
      structuredClone: typeof structuredClone !== 'undefined' ? structuredClone : undefined,
    };

    // Remove undefined entries
    for (const key of Object.keys(sandbox)) {
      if (sandbox[key] === undefined) delete sandbox[key];
    }

    const wrappedCode = `(async () => {\n${instrumentedCode}\nreturn __vars;\n})()`;

    try {
      const script = new vm.Script(wrappedCode, {
        filename: 'agent-plan.js',
      });

      const context = vm.createContext(sandbox);
      const result = await script.runInContext(context);

      this.variables = result || __vars;
      return this.variables;
    } catch (error) {
      if (error instanceof StopSignal) {
        this.socket.emit('exec:stopped', {});
        return null;
      }
      // Attach current line info to error
      error.line = this.currentLine;
      throw error;
    }
  }
}

class StopSignal extends Error {
  constructor() {
    super('__EXECUTION_STOPPED__');
    this.name = 'StopSignal';
  }
}

module.exports = { Executor };
