import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const extractJar = promisify(execFile);

export async function startSpring(jarPath, t, token) {
  const directory = await mkdtemp(join(tmpdir(), 'iknow-spring-readiness-'));
  const jdkTool = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', name) : name);
  let child;
  let closed = false;
  let output = '';
  t.after(async () => {
    try {
      if (child && !closed) {
        const shutdown = once(child, 'close', { signal: AbortSignal.timeout(15_000) });
        child.stdin.end();
        const [exitCode] = await shutdown;
        assert.equal(exitCode, 0, output);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  await extractJar(jdkTool('jar'), ['xf', jarPath], { cwd: directory, timeout: 30_000 });
  const classpath = [join(directory, 'BOOT-INF/classes'), join(directory, 'BOOT-INF/lib/*')].join(delimiter);
  const source = fileURLToPath(new URL('./SpringReadinessFixture.java', import.meta.url));
  child = spawn(jdkTool('java'), ['--class-path', classpath, source], {
    cwd: directory,
    env: { ...process.env, FIXTURE_WORKFLOW_TOKEN: token }
  });
  const messages = new EventEmitter();
  child.once('close', () => {
    closed = true;
    messages.emit('message', '');
  });
  const addOutput = (chunk) => {
    output = (output + chunk).slice(-8000);
  };
  child.on('error', addOutput);
  child.stdin.on('error', addOutput);
  child.stderr.on('data', addOutput);
  createInterface({ input: child.stdout }).on('line', (line) => {
    addOutput(line + '\n');
    if (line.startsWith('FIXTURE ')) messages.emit('message', line.slice('FIXTURE '.length));
  });

  async function exchange(expected, command) {
    try {
      assert.equal(closed, false);
      const next = once(messages, 'message', { signal: AbortSignal.timeout(40_000) });
      if (command) child.stdin.write(command + '\n');
      const [message] = await next;
      assert.match(message, expected);
      return message;
    } catch (error) {
      throw new Error('Spring fixture did not respond as expected.\n' + output, { cause: error });
    }
  }
  const ready = await exchange(/^origin http:\/\/127\.0\.0\.1:\d+$/);
  return {
    origin: ready.slice('origin '.length),
    hold: () => exchange(/^held$/, 'hold'),
    release: () => exchange(/^released$/, 'release')
  };
}
