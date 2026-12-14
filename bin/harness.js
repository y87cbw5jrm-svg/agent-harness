#!/usr/bin/env node
import { run } from '../src/cli.js';
import { HarnessError } from '../src/util.js';

run(process.argv.slice(2)).then(code => {
  if (code !== null && code !== undefined) process.exitCode = code;
}).catch(error => {
  if (error instanceof HarnessError) process.stderr.write(`${error.message}\n`);
  else process.stderr.write(`${error && error.stack || error}\n`);
  process.exitCode = 1;
});
