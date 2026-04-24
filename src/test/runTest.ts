#!/usr/bin/env node
/**
 * Standalone test runner — runs unit tests without VS Code.
 * Used in Docker / CI environments.
 *
 * Usage: node out/test/runTest.js
 */

'use strict';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const MochaRunner = require('mocha');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pathUtil = require('path');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const fsUtil = require('fs');

const mochaInstance = new MochaRunner({
  ui: 'bdd',
  color: true,
  timeout: 15000,
  reporter: process.env.CI ? 'min' : 'spec',
});

// Discover test files
const testDir = pathUtil.join(__dirname, 'suite');

if (!fsUtil.existsSync(testDir)) {
  console.error('❌ Test directory not found:', testDir);
  console.error('Run "npm run compile" first.');
  process.exit(1);
}

const files = fsUtil.readdirSync(testDir)
  .filter((f: string) => f.endsWith('.test.js'))
  .map((f: string) => pathUtil.join(testDir, f));

if (files.length === 0) {
  console.error('❌ No test files found in', testDir);
  process.exit(1);
}

console.log(`\n📋 LocalCI Guard — Unit Tests`);
console.log(`   Found ${files.length} test file(s)\n`);

for (const file of files) {
  mochaInstance.addFile(file);
}

mochaInstance.run((failures: number) => {
  if (failures > 0) {
    console.error(`\n❌ ${failures} test(s) failed`);
    process.exit(1);
  } else {
    console.log('\n✅ All tests passed');
    process.exit(0);
  }
});
