import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { logger } from '../utils/logger';

export interface WorkflowStep {
  name?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  if?: string;
}

export interface WorkflowJob {
  name?: string;
  'runs-on': string | string[];
  steps: WorkflowStep[];
  needs?: string | string[];
  if?: string;
  env?: Record<string, string>;
}

export interface WorkflowOn {
  push?: { branches?: string[]; paths?: string[] };
  pull_request?: { branches?: string[] };
  workflow_dispatch?: unknown;
  schedule?: Array<{ cron: string }>;
  [key: string]: unknown;
}

export interface ParsedWorkflow {
  name?: string;
  on: WorkflowOn;
  jobs: Record<string, WorkflowJob>;
  env?: Record<string, string>;
}

export interface WorkflowFile {
  filePath: string;
  fileName: string;
  workflow: ParsedWorkflow | null;
  errors: string[];
  isValid: boolean;
}

export class WorkflowParser {
  private diagnosticCollection: vscode.DiagnosticCollection;

  constructor() {
    this.diagnosticCollection = vscode.languages.createDiagnosticCollection('localci-yaml');
  }

  /**
   * Discover all GitHub Actions workflow files in the workspace.
   */
  async discoverWorkflows(workspacePath: string): Promise<WorkflowFile[]> {
    const workflowDir = path.join(workspacePath, '.github', 'workflows');

    if (!fs.existsSync(workflowDir)) {
      logger.info('No .github/workflows directory found');
      return [];
    }

    const files = fs.readdirSync(workflowDir).filter(
      (f) => f.endsWith('.yml') || f.endsWith('.yaml')
    );

    if (files.length === 0) {
      logger.info('No workflow files found');
      return [];
    }

    const results: WorkflowFile[] = [];
    for (const file of files) {
      const filePath = path.join(workflowDir, file);
      const parsed = await this.parseWorkflow(filePath);
      results.push(parsed);
    }

    logger.info(`Discovered ${results.length} workflow file(s)`);
    return results;
  }

  /**
   * Parse a single workflow YAML file.
   */
  async parseWorkflow(filePath: string): Promise<WorkflowFile> {
    const fileName = path.basename(filePath);
    const errors: string[] = [];

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const workflow = yaml.load(content) as ParsedWorkflow;

      if (!workflow || typeof workflow !== 'object') {
        errors.push('Workflow file is empty or invalid YAML');
        return { filePath, fileName, workflow: null, errors, isValid: false };
      }

      // Validate required fields
      const validationErrors = this.validateWorkflow(workflow, filePath, content);
      errors.push(...validationErrors);

      const isValid = errors.length === 0;

      if (!isValid) {
        logger.warn(`Workflow ${fileName} has ${errors.length} validation error(s)`);
      }

      return { filePath, fileName, workflow, errors, isValid };
    } catch (err) {
      if (err instanceof yaml.YAMLException) {
        const yamlErr = err as yaml.YAMLException;
        const msg = `YAML parse error at line ${yamlErr.mark?.line ?? '?'}: ${yamlErr.reason}`;
        errors.push(msg);
        this.reportYamlError(filePath, yamlErr);
      } else {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        errors.push(`Failed to read file: ${msg}`);
      }

      return { filePath, fileName, workflow: null, errors, isValid: false };
    }
  }

  /**
   * Validate workflow structure and report diagnostics.
   */
  private validateWorkflow(
    workflow: ParsedWorkflow,
    filePath: string,
    content: string
  ): string[] {
    const errors: string[] = [];
    const diagnostics: vscode.Diagnostic[] = [];
    const lines = content.split('\n');

    const uri = vscode.Uri.file(filePath);

    if (!workflow.on) {
      errors.push("Missing required field 'on' (trigger events)");
      const range = new vscode.Range(0, 0, 0, 0);
      diagnostics.push(
        new vscode.Diagnostic(range, "Missing required field 'on'", vscode.DiagnosticSeverity.Error)
      );
    }

    if (!workflow.jobs || Object.keys(workflow.jobs).length === 0) {
      errors.push("Missing required field 'jobs' or no jobs defined");
      const range = new vscode.Range(0, 0, 0, 0);
      diagnostics.push(
        new vscode.Diagnostic(range, "No jobs defined", vscode.DiagnosticSeverity.Error)
      );
    } else {
      for (const [jobId, job] of Object.entries(workflow.jobs)) {
        if (!job['runs-on']) {
          const lineNo = this.findLineNumber(lines, `${jobId}:`);
          const range = new vscode.Range(lineNo, 0, lineNo, 100);
          const msg = `Job '${jobId}' is missing 'runs-on'`;
          errors.push(msg);
          diagnostics.push(new vscode.Diagnostic(range, msg, vscode.DiagnosticSeverity.Error));
        }

        if (!job.steps || job.steps.length === 0) {
          const lineNo = this.findLineNumber(lines, `${jobId}:`);
          const range = new vscode.Range(lineNo, 0, lineNo, 100);
          const msg = `Job '${jobId}' has no steps`;
          errors.push(msg);
          diagnostics.push(new vscode.Diagnostic(range, msg, vscode.DiagnosticSeverity.Warning));
        }
      }
    }

    this.diagnosticCollection.set(uri, diagnostics);
    return errors;
  }

  private reportYamlError(filePath: string, err: yaml.YAMLException): void {
    const uri = vscode.Uri.file(filePath);
    const line = err.mark?.line ?? 0;
    const col = err.mark?.column ?? 0;
    const range = new vscode.Range(line, col, line, col + 10);
    const diagnostic = new vscode.Diagnostic(
      range,
      `YAML Error: ${err.reason}`,
      vscode.DiagnosticSeverity.Error
    );
    this.diagnosticCollection.set(uri, [diagnostic]);
  }

  private findLineNumber(lines: string[], search: string): number {
    const idx = lines.findIndex((l) => l.includes(search));
    return idx >= 0 ? idx : 0;
  }

  /**
   * Get list of events from a workflow's 'on' field.
   */
  getWorkflowEvents(workflow: ParsedWorkflow): string[] {
    if (!workflow.on) return [];
    if (typeof workflow.on === 'string') return [workflow.on];
    if (Array.isArray(workflow.on)) return workflow.on;
    return Object.keys(workflow.on);
  }

  /**
   * Watch workflow files for changes.
   */
  watchWorkflows(
    workspacePath: string,
    onChange: (filePath: string) => void
  ): vscode.FileSystemWatcher {
    const pattern = new vscode.RelativePattern(workspacePath, '.github/workflows/*.{yml,yaml}');
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);

    watcher.onDidChange((uri) => onChange(uri.fsPath));
    watcher.onDidCreate((uri) => onChange(uri.fsPath));
    watcher.onDidDelete((uri) => {
      this.diagnosticCollection.delete(uri);
      onChange(uri.fsPath);
    });

    return watcher;
  }

  dispose(): void {
    this.diagnosticCollection.dispose();
  }
}
