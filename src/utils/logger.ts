import * as vscode from 'vscode';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

export class Logger {
  private static instance: Logger;
  private outputChannel: vscode.OutputChannel;
  private logLevel: LogLevel = LogLevel.INFO;

  private constructor() {
    this.outputChannel = vscode.window.createOutputChannel('LocalCI Guard Logs');
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  setLogLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  private formatMessage(level: string, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level}] ${message}`;
  }

  debug(message: string): void {
    if (this.logLevel <= LogLevel.DEBUG) {
      this.outputChannel.appendLine(this.formatMessage('DEBUG', message));
    }
  }

  info(message: string): void {
    if (this.logLevel <= LogLevel.INFO) {
      this.outputChannel.appendLine(this.formatMessage('INFO', message));
    }
  }

  warn(message: string): void {
    if (this.logLevel <= LogLevel.WARN) {
      this.outputChannel.appendLine(this.formatMessage('WARN', message));
    }
  }

  error(message: string, err?: unknown): void {
    if (this.logLevel <= LogLevel.ERROR) {
      const errMsg = err instanceof Error ? `: ${err.message}` : '';
      this.outputChannel.appendLine(this.formatMessage('ERROR', `${message}${errMsg}`));
    }
  }

  appendRaw(text: string): void {
    this.outputChannel.append(text);
  }

  show(): void {
    this.outputChannel.show(true);
  }

  clear(): void {
    this.outputChannel.clear();
  }

  dispose(): void {
    this.outputChannel.dispose();
  }
}

export const logger = Logger.getInstance();
