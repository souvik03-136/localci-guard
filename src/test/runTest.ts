#!/usr/bin/env node
/**
 * Standalone test runner — runs unit tests without VS Code.
 * Used in Docker / CI environments.
 *
 * Usage: node out/test/runTest.js
 */

'use strict';

const Mocha = require('mocha');
const path = require('path');
const fs = require('fs');

const mocha = new Mocha({
  ui: 'bdd',
  color: true,
  timeout: 15000,
  reporter: process.env.CI ? 'min' : 'spec',
});

// Discover test files
const testDir = path.join(__dirname, 'suite');

if (!fs.existsSync(testDir)) {
  console.error('❌ Test directory not found:', testDir);
  console.error('Run "npm run compile" first.');
  process.exit(1);
}

const files = fs.readdirSync(testDir)
  .filter(f => f.endsWith('.test.js'))
  .map(f => path.join(testDir, f));

if (files.length === 0) {
  console.error('❌ No test files found in', testDir);
  process.exit(1);
}

console.log(`\n📋 LocalCI Guard — Unit Tests`);
console.log(`   Found ${files.length} test file(s)\n`);

for (const file of files) {
  mocha.addFile(file);
}

mocha.run(failures => {
  if (failures > 0) {
    console.error(`\n❌ ${failures} test(s) failed`);
    process.exit(1);
  } else {
    console.log('\n✅ All tests passed');
    process.exit(0);
  }
});
