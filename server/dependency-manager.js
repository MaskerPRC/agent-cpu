const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const NODE_BUILTINS = new Set([
  'assert', 'buffer', 'child_process', 'cluster', 'console', 'constants',
  'crypto', 'dgram', 'dns', 'domain', 'events', 'fs', 'http', 'http2',
  'https', 'module', 'net', 'os', 'path', 'perf_hooks', 'process',
  'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder',
  'sys', 'timers', 'tls', 'tty', 'url', 'util', 'v8', 'vm', 'wasi',
  'worker_threads', 'zlib',
]);

const AGENT_BUILTINS = new Set([
  'llmcall', 'agentcall', 'gencall', 'log', 'store', 'load',
]);

class DependencyManager {
  constructor() {
    this.sandboxDir = path.join(os.tmpdir(), `agent-cpu-deps-${Date.now()}`);
    this.installed = new Set();
  }

  analyze(code) {
    const deps = new Set();

    // Match require('pkg') and require("pkg")
    const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    let match;
    while ((match = requireRegex.exec(code)) !== null) {
      const moduleName = match[1];
      // Extract package name (handle scoped packages and subpaths)
      const pkgName = moduleName.startsWith('@')
        ? moduleName.split('/').slice(0, 2).join('/')
        : moduleName.split('/')[0];

      if (!NODE_BUILTINS.has(pkgName) && !AGENT_BUILTINS.has(pkgName)) {
        deps.add(pkgName);
      }
    }

    return Array.from(deps);
  }

  async install(deps, onProgress) {
    if (deps.length === 0) return;

    if (!fs.existsSync(this.sandboxDir)) {
      fs.mkdirSync(this.sandboxDir, { recursive: true });
    }

    const pkgJson = {
      name: 'agent-cpu-sandbox',
      version: '1.0.0',
      private: true,
    };
    fs.writeFileSync(
      path.join(this.sandboxDir, 'package.json'),
      JSON.stringify(pkgJson, null, 2)
    );

    for (const dep of deps) {
      if (this.installed.has(dep)) {
        if (onProgress) onProgress({ dep, status: 'cached' });
        continue;
      }

      if (onProgress) onProgress({ dep, status: 'installing' });

      try {
        execSync(`npm install ${dep} --save --legacy-peer-deps`, {
          cwd: this.sandboxDir,
          stdio: 'pipe',
          timeout: 120000,
        });
        this.installed.add(dep);
        if (onProgress) onProgress({ dep, status: 'installed' });
      } catch (err) {
        if (onProgress) onProgress({ dep, status: 'failed', error: err.message });
        throw new Error(`Failed to install dependency "${dep}": ${err.message}`);
      }
    }
  }

  getModulePaths() {
    const paths = [];
    const nodeModulesPath = path.join(this.sandboxDir, 'node_modules');
    if (fs.existsSync(nodeModulesPath)) {
      paths.push(this.sandboxDir);
    }
    return paths;
  }

  cleanup() {
    try {
      if (fs.existsSync(this.sandboxDir)) {
        fs.rmSync(this.sandboxDir, { recursive: true, force: true });
      }
    } catch {
      // ignore cleanup errors
    }
  }
}

module.exports = { DependencyManager };
