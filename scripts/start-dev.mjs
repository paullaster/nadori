import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Parse port/host flags gracefully (handles both Next.js -p/-H and Vite-style --port=/--host=)
const args = process.argv.slice(2);
let port = process.env.DEFAULT_APP_PORT || '3000';
let host = '0.0.0.0';

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if ((arg === '-p' || arg === '--port') && args[i + 1]) {
    port = args[i + 1];
    i += 1;
  } else if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length);
  } else if ((arg === '-H' || arg === '--hostname' || arg === '--host') && args[i + 1]) {
    host = args[i + 1];
    i += 1;
  } else if (arg.startsWith('--host=')) {
    host = arg.slice('--host='.length);
  } else if (arg.startsWith('--hostname=')) {
    host = arg.slice('--hostname='.length);
  }
}

// Clear stale Next.js dev lock if left behind by a hard restart
const lockPath = path.resolve(process.cwd(), '.next', 'dev', 'lock');
try {
  if (fs.existsSync(lockPath)) {
    fs.rmSync(lockPath, { force: true });
  }
} catch {
  // Ignore if lock is unavailable or already removed
}

const nextBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'next');
const child = spawn(nextBin, ['dev', '-p', String(port), '-H', host], {
  stdio: 'inherit',
  env: process.env,
});

const forwardSignal = (signal) => {
  if (!child.killed) {
    try {
      child.kill(signal);
    } catch {
      // Ignore if child already exited
    }
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.exit(0);
  }
  process.exit(code ?? 0);
});
