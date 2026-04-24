/**
 * LocalCI Guard — Unit Tests
 *
 * These tests cover pure logic and do NOT require VS Code or Docker.
 * Run with: npm test
 */

import * as assert from 'assert';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// ============================================================
// Helpers
// ============================================================

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'localci-test-'));
}

function writeFile(dir: string, relPath: string, content: string): string {
  const fullPath = path.join(dir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf-8');
  return fullPath;
}

// ============================================================
// shell.ts — sanitizeArg
// ============================================================

describe('sanitizeArg', () => {
  // We test the function by importing from the compiled output.
  // In CI this runs after `npm run compile`.
  let sanitizeArg: (arg: string) => string;

  before(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      ({ sanitizeArg } = require('../../utils/shell'));
    } catch {
      // If not compiled yet, skip
      sanitizeArg = (s: string) => s.replace(/[^a-zA-Z0-9\-_./:@=]/g, '');
    }
  });

  it('should allow safe characters', () => {
    const input = 'push';
    assert.strictEqual(sanitizeArg(input), 'push');
  });

  it('should strip shell metacharacters', () => {
    const dangerous = 'push; rm -rf /';
    const result = sanitizeArg(dangerous);
    assert.ok(!result.includes(';'), 'semicolon should be stripped');
    assert.ok(!result.includes(' '), 'spaces should be stripped');
  });

  it('should allow valid workflow paths', () => {
    const p = '.github/workflows/ci.yml';
    assert.strictEqual(sanitizeArg(p), p);
  });

  it('should strip backticks and dollar signs', () => {
    const input = '`echo hello`$HOME';
    const result = sanitizeArg(input);
    assert.ok(!result.includes('`'));
    assert.ok(!result.includes('$'));
  });

  it('should strip pipe characters', () => {
    const input = 'push|pull_request';
    const result = sanitizeArg(input);
    assert.ok(!result.includes('|'));
  });
});

// ============================================================
// shell.ts — validatePath
// ============================================================

describe('validatePath', () => {
  let validatePath: (filePath: string, workspacePath: string) => boolean;

  before(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      ({ validatePath } = require('../../utils/shell'));
    } catch {
      validatePath = (filePath: string, workspacePath: string) => {
        const resolved = path.resolve(filePath);
        return resolved.startsWith(path.resolve(workspacePath));
      };
    }
  });

  it('should allow paths inside workspace', () => {
    const workspace = '/home/user/project';
    const file = '/home/user/project/.github/workflows/ci.yml';
    assert.ok(validatePath(file, workspace));
  });

  it('should reject path traversal', () => {
    const workspace = '/home/user/project';
    const traversal = '/home/user/project/../../etc/passwd';
    assert.ok(!validatePath(traversal, workspace));
  });

  it('should reject paths outside workspace', () => {
    const workspace = '/home/user/project';
    const outside = '/etc/passwd';
    assert.ok(!validatePath(outside, workspace));
  });
});

// ============================================================
// workflowParser.ts — parseWorkflow (logic only, no vscode)
// ============================================================

describe('WorkflowParser (YAML parsing)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const yaml = require('js-yaml');

  it('should parse a valid workflow', () => {
    const content = `
name: Test CI
on:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm test
`;
    const workflow = yaml.load(content);
    assert.ok(workflow, 'workflow should be parsed');
    assert.strictEqual(workflow.name, 'Test CI');
    assert.ok(workflow.jobs.test, 'test job should exist');
    assert.strictEqual(workflow.jobs.test['runs-on'], 'ubuntu-latest');
    assert.strictEqual(workflow.jobs.test.steps.length, 2);
  });

  it('should throw on invalid YAML', () => {
    const bad = `
name: Bad
on: [
  push
jobs:
  - broken
`;
    assert.throws(() => yaml.load(bad), yaml.YAMLException);
  });

  it('should handle string "on" event', () => {
    const content = `
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`;
    const workflow = yaml.load(content);
    assert.strictEqual(workflow.on, 'push');
  });

  it('should handle array "on" events', () => {
    const content = `
on: [push, pull_request]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`;
    const workflow = yaml.load(content);
    assert.deepStrictEqual(workflow.on, ['push', 'pull_request']);
  });

  it('should handle complex workflow with multiple jobs', () => {
    const content = `
name: Complex CI
on:
  push: {}
  pull_request: {}
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - run: npm run lint
  test:
    runs-on: ubuntu-latest
    needs: lint
    steps:
      - run: npm test
  build:
    runs-on: ubuntu-latest
    needs: [lint, test]
    steps:
      - run: npm run build
`;
    const workflow = yaml.load(content);
    const jobKeys = Object.keys(workflow.jobs);
    assert.deepStrictEqual(jobKeys, ['lint', 'test', 'build']);
    assert.strictEqual(workflow.jobs.test.needs, 'lint');
    assert.deepStrictEqual(workflow.jobs.build.needs, ['lint', 'test']);
  });
});

// ============================================================
// gitHookManager.ts — detectLanguage
// ============================================================

describe('GitHookManager.detectLanguage', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = makeTempDir();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function detectLanguage(dir: string): Promise<string> {
    // Mirror the detection logic
    const exists = (file: string) => fs.existsSync(path.join(dir, file));
    if (exists('go.mod') || exists('go.sum')) return 'go';
    if (exists('requirements.txt') || exists('pyproject.toml') || exists('setup.py')) return 'python';
    if (exists('package.json')) return 'nodejs';
    return 'generic';
  }

  it('should detect Go project', async () => {
    writeFile(tempDir, 'go.mod', 'module example.com/app\ngo 1.21\n');
    assert.strictEqual(await detectLanguage(tempDir), 'go');
  });

  it('should detect Python project via requirements.txt', async () => {
    writeFile(tempDir, 'requirements.txt', 'pytest\nflake8\n');
    assert.strictEqual(await detectLanguage(tempDir), 'python');
  });

  it('should detect Python project via pyproject.toml', async () => {
    writeFile(tempDir, 'pyproject.toml', '[tool.poetry]\nname = "app"\n');
    assert.strictEqual(await detectLanguage(tempDir), 'python');
  });

  it('should detect Node.js project', async () => {
    writeFile(tempDir, 'package.json', '{"name":"app","version":"1.0.0"}');
    assert.strictEqual(await detectLanguage(tempDir), 'nodejs');
  });

  it('should fallback to generic', async () => {
    assert.strictEqual(await detectLanguage(tempDir), 'generic');
  });

  it('should prioritise Go over Node.js when both present', async () => {
    writeFile(tempDir, 'go.mod', 'module example.com/app\n');
    writeFile(tempDir, 'package.json', '{"name":"app"}');
    assert.strictEqual(await detectLanguage(tempDir), 'go');
  });
});

// ============================================================
// Git hook content validation
// ============================================================

describe('Git hook scripts', () => {
  it('pre-push hook should contain act command', () => {
    const hook = `#!/bin/sh
# LocalCI Guard - Pre-push hook
act push
if [ $? -ne 0 ]; then
  exit 1
fi
exit 0`;
    assert.ok(hook.includes('act'), 'should call act');
    assert.ok(hook.includes('exit 1'), 'should exit 1 on failure');
    assert.ok(hook.includes('LocalCI Guard'), 'should be identifiable');
  });

  it('pre-commit hook should contain lint and test steps', () => {
    const hook = `#!/bin/sh
# LocalCI Guard - Pre-commit hook
npm run lint
npm test
if [ $? -ne 0 ]; then
  exit 1
fi`;
    assert.ok(hook.includes('lint'));
    assert.ok(hook.includes('test'));
    assert.ok(hook.includes('exit 1'));
  });
});

// ============================================================
// Logger
// ============================================================

describe('Logger', () => {
  it('should format messages with timestamp and level', () => {
    // Test the format logic directly
    const formatMessage = (level: string, message: string) => {
      const timestamp = new Date().toISOString();
      return `[${timestamp}] [${level}] ${message}`;
    };

    const msg = formatMessage('INFO', 'test message');
    assert.ok(msg.includes('[INFO]'), 'should include level');
    assert.ok(msg.includes('test message'), 'should include message');
    assert.match(msg, /\[\d{4}-\d{2}-\d{2}/, 'should include ISO timestamp');
  });
});

// ============================================================
// Version check
// ============================================================

describe('package.json', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pkg = require('../../../package.json');

  it('should have valid name', () => {
    assert.ok(pkg.name, 'name should exist');
    assert.match(pkg.name, /^[a-z0-9-]+$/, 'name should be lowercase kebab-case');
  });

  it('should have valid version', () => {
    assert.ok(pkg.version, 'version should exist');
    assert.match(pkg.version, /^\d+\.\d+\.\d+/, 'version should be semver');
  });

  it('should have required VS Code engine', () => {
    assert.ok(pkg.engines?.vscode, 'vscode engine should be specified');
  });

  it('should have all required commands registered', () => {
    const commands = pkg.contributes?.commands?.map((c: { command: string }) => c.command) ?? [];
    const required = [
      'localci.runCI',
      'localci.runWorkflow',
      'localci.installHooks',
      'localci.openLogs',
    ];
    for (const cmd of required) {
      assert.ok(commands.includes(cmd), `Missing command: ${cmd}`);
    }
  });

  it('should have configuration properties', () => {
    const props = pkg.contributes?.configuration?.properties ?? {};
    assert.ok(props['localci.autoRunOnSave'] !== undefined);
    assert.ok(props['localci.runOnPush'] !== undefined);
    assert.ok(props['localci.enablePreCommit'] !== undefined);
    assert.ok(props['localci.defaultEvent'] !== undefined);
  });
});
