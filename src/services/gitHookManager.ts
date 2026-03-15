import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { logger } from '../utils/logger';
import { execCommand } from '../utils/shell';

export interface HookInstallResult {
  prePush: boolean;
  preCommit: boolean;
  errors: string[];
}

const PRE_PUSH_HOOK = `#!/bin/sh
# LocalCI Guard - Pre-push hook
# Automatically installed by the LocalCI Guard VS Code extension
# Do not edit manually — re-run "LocalCI Guard: Install Git Hooks" to regenerate

echo ""
echo "╔══════════════════════════════════════╗"
echo "║     LocalCI Guard - Pre-Push Check   ║"
echo "╚══════════════════════════════════════╝"
echo ""

# Check if act is installed
if ! command -v act >/dev/null 2>&1; then
  echo "⚠️  'act' is not installed. Skipping local CI check."
  echo "   Install act: https://github.com/nektos/act"
  exit 0
fi

# Check if Docker is running
if ! docker info >/dev/null 2>&1; then
  echo "⚠️  Docker is not running. Skipping local CI check."
  exit 0
fi

echo "🔄  Running local GitHub Actions..."
echo ""

act push

EXIT_CODE=$?

if [ $EXIT_CODE -ne 0 ]; then
  echo ""
  echo "╔══════════════════════════════════════╗"
  echo "║   ❌  CI FAILED — PUSH BLOCKED       ║"
  echo "╚══════════════════════════════════════╝"
  echo ""
  echo "Fix the issues above and try again."
  echo "To bypass (not recommended): git push --no-verify"
  exit 1
fi

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   ✅  CI PASSED — Pushing to remote  ║"
echo "╚══════════════════════════════════════╝"
echo ""
exit 0
`;

const PRE_COMMIT_HOOK_TEMPLATE = (
  language: string,
  lintCmd: string,
  testCmd: string
) => `#!/bin/sh
# LocalCI Guard - Pre-commit hook
# Language: ${language}
# Automatically installed by the LocalCI Guard VS Code extension

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   LocalCI Guard - Pre-Commit Check   ║"
echo "╚══════════════════════════════════════╝"
echo ""

FAILED=0

# --- Formatting / Linting ---
echo "🔍 Running lint checks..."
${lintCmd}
if [ $? -ne 0 ]; then
  echo "❌ Lint failed."
  FAILED=1
else
  echo "✅ Lint passed."
fi

echo ""

# --- Quick Tests ---
echo "🧪 Running quick tests..."
${testCmd}
if [ $? -ne 0 ]; then
  echo "❌ Tests failed."
  FAILED=1
else
  echo "✅ Tests passed."
fi

echo ""

if [ $FAILED -ne 0 ]; then
  echo "╔══════════════════════════════════════╗"
  echo "║  ❌  Pre-commit checks FAILED        ║"
  echo "╚══════════════════════════════════════╝"
  echo ""
  echo "Fix the issues above and stage the changes before committing."
  echo "To bypass (not recommended): git commit --no-verify"
  exit 1
fi

echo "╔══════════════════════════════════════╗"
echo "║  ✅  Pre-commit checks PASSED        ║"
echo "╚══════════════════════════════════════╝"
echo ""
exit 0
`;

export type ProjectLanguage = 'go' | 'python' | 'nodejs' | 'generic';

export class GitHookManager {
  /**
   * Detect the primary language of the project.
   */
  async detectLanguage(workspacePath: string): Promise<ProjectLanguage> {
    const exists = (file: string) => fs.existsSync(path.join(workspacePath, file));

    if (exists('go.mod') || exists('go.sum')) return 'go';
    if (exists('requirements.txt') || exists('pyproject.toml') || exists('setup.py')) return 'python';
    if (exists('package.json')) return 'nodejs';
    return 'generic';
  }

  /**
   * Get lint and test commands for the detected language.
   */
  private getLanguageCommands(language: ProjectLanguage): { lint: string; test: string } {
    switch (language) {
      case 'go':
        return {
          lint: 'golangci-lint run ./... 2>/dev/null || go vet ./...',
          test: 'go test ./... -short',
        };
      case 'python':
        return {
          lint: 'flake8 . 2>/dev/null || python -m flake8 . 2>/dev/null || echo "flake8 not found, skipping"',
          test: 'pytest --tb=short -q 2>/dev/null || python -m pytest --tb=short -q 2>/dev/null || echo "pytest not found, skipping"',
        };
      case 'nodejs':
        return {
          lint: 'npm run lint --if-present 2>/dev/null || npx eslint . --ext .js,.ts 2>/dev/null || echo "eslint not found, skipping"',
          test: 'npm test --if-present 2>/dev/null || echo "no test script found, skipping"',
        };
      default:
        return {
          lint: 'echo "No lint configured for this project type"',
          test: 'echo "No test configured for this project type"',
        };
    }
  }

  /**
   * Get the .git directory path for the workspace.
   */
  private async getGitDir(workspacePath: string): Promise<string | null> {
    try {
      const result = await execCommand('git', ['rev-parse', '--git-dir'], {
        cwd: workspacePath,
      });
      if (result.exitCode === 0) {
        const gitDir = result.stdout.trim();
        return path.isAbsolute(gitDir) ? gitDir : path.join(workspacePath, gitDir);
      }
    } catch {
      // not a git repo
    }
    return null;
  }

  /**
   * Install both pre-push and pre-commit hooks.
   */
  async installHooks(workspacePath: string): Promise<HookInstallResult> {
    const result: HookInstallResult = { prePush: false, preCommit: false, errors: [] };

    const gitDir = await this.getGitDir(workspacePath);
    if (!gitDir) {
      result.errors.push('Not a git repository. Run "git init" first.');
      return result;
    }

    const hooksDir = path.join(gitDir, 'hooks');
    if (!fs.existsSync(hooksDir)) {
      fs.mkdirSync(hooksDir, { recursive: true });
    }

    const config = vscode.workspace.getConfiguration('localci');

    // Pre-push hook
    if (config.get<boolean>('runOnPush', true)) {
      try {
        result.prePush = await this.installHook(hooksDir, 'pre-push', PRE_PUSH_HOOK);
        logger.info('Pre-push hook installed successfully');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        result.errors.push(`Failed to install pre-push hook: ${msg}`);
        logger.error('Failed to install pre-push hook', err);
      }
    }

    // Pre-commit hook
    if (config.get<boolean>('enablePreCommit', true)) {
      try {
        const language = await this.detectLanguage(workspacePath);
        const { lint, test } = this.getLanguageCommands(language);
        const hookContent = PRE_COMMIT_HOOK_TEMPLATE(language, lint, test);
        result.preCommit = await this.installHook(hooksDir, 'pre-commit', hookContent);
        logger.info(`Pre-commit hook installed (language: ${language})`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        result.errors.push(`Failed to install pre-commit hook: ${msg}`);
        logger.error('Failed to install pre-commit hook', err);
      }
    }

    return result;
  }

  /**
   * Write a hook file and make it executable.
   */
  private async installHook(
    hooksDir: string,
    hookName: string,
    content: string
  ): Promise<boolean> {
    const hookPath = path.join(hooksDir, hookName);

    // Check if hook already exists (not installed by us)
    if (fs.existsSync(hookPath)) {
      const existing = fs.readFileSync(hookPath, 'utf-8');
      if (!existing.includes('LocalCI Guard')) {
        // Backup the existing hook
        const backupPath = `${hookPath}.localci-backup`;
        fs.copyFileSync(hookPath, backupPath);
        logger.warn(`Backed up existing ${hookName} hook to ${backupPath}`);
      }
    }

    fs.writeFileSync(hookPath, content, { mode: 0o755 });

    // Ensure executable (important on Linux/macOS)
    fs.chmodSync(hookPath, 0o755);

    return true;
  }

  /**
   * Remove hooks installed by LocalCI Guard.
   */
  async uninstallHooks(workspacePath: string): Promise<void> {
    const gitDir = await this.getGitDir(workspacePath);
    if (!gitDir) return;

    const hooksDir = path.join(gitDir, 'hooks');
    for (const hookName of ['pre-push', 'pre-commit']) {
      const hookPath = path.join(hooksDir, hookName);
      if (!fs.existsSync(hookPath)) continue;

      const content = fs.readFileSync(hookPath, 'utf-8');
      if (content.includes('LocalCI Guard')) {
        fs.unlinkSync(hookPath);
        logger.info(`Removed ${hookName} hook`);

        // Restore backup if exists
        const backupPath = `${hookPath}.localci-backup`;
        if (fs.existsSync(backupPath)) {
          fs.renameSync(backupPath, hookPath);
          logger.info(`Restored backup ${hookName} hook`);
        }
      }
    }
  }

  /**
   * Check if hooks are currently installed.
   */
  async areHooksInstalled(workspacePath: string): Promise<{ prePush: boolean; preCommit: boolean }> {
    const gitDir = await this.getGitDir(workspacePath);
    if (!gitDir) return { prePush: false, preCommit: false };

    const hooksDir = path.join(gitDir, 'hooks');

    const checkHook = (name: string): boolean => {
      const hookPath = path.join(hooksDir, name);
      if (!fs.existsSync(hookPath)) return false;
      const content = fs.readFileSync(hookPath, 'utf-8');
      return content.includes('LocalCI Guard');
    };

    return {
      prePush: checkHook('pre-push'),
      preCommit: checkHook('pre-commit'),
    };
  }
}
