import { spawnSync } from 'node:child_process';
import process from 'node:process';

const npmCliPath = process.env.npm_execpath;
const composeArgs = [
  'compose',
  '-p',
  'health-assessment-test',
  '-f',
  'compose.test.yml',
];
const externalDatabaseUrl = process.env.TEST_DATABASE_URL;
const testPort = process.env.HEALTH_TEST_DB_PORT ?? '55433';
const testDatabaseUrl =
  externalDatabaseUrl ??
  `postgres://health:health@127.0.0.1:${testPort}/health_test`;
const childEnv = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl,
  TEST_DATABASE_URL: testDatabaseUrl,
};
delete childEnv.E2E_BASE_URL;

function run(command, args, shell = false) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: childEnv,
    shell,
    stdio: 'inherit',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited with ${result.status}`);
  }
}

function runNpm(args) {
  if (npmCliPath) {
    run(process.execPath, [npmCliPath, ...args]);
    return;
  }
  run('npm', args, process.platform === 'win32');
}

let startedTestDatabase = false;

try {
  if (!externalDatabaseUrl) {
    run('docker', [...composeArgs, 'up', '-d', '--wait']);
    startedTestDatabase = true;
  }

  runNpm(['run', 'test:unit']);
  runNpm(['run', 'db:migrate']);
  runNpm(['run', 'test:integration']);
  runNpm(['run', 'test:e2e']);
  console.log('\nAll unit, integration and end-to-end tests passed.');
} catch (error) {
  console.error(`\nTest run failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  if (startedTestDatabase) {
    console.log('\nCleaning up the temporary test database...');
    const cleanup = spawnSync(
      'docker',
      [...composeArgs, 'down', '--remove-orphans'],
      {
        cwd: process.cwd(),
        env: childEnv,
        stdio: 'inherit',
      },
    );
    if (cleanup.status !== 0 && !process.exitCode) {
      process.exitCode = 1;
    }
  }
}
