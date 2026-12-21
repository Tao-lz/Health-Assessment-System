import net from 'node:net';
import process from 'node:process';
import 'dotenv/config';

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://health:health@localhost:5432/health';
const parsed = new URL(databaseUrl);
const host = parsed.hostname;
const port = Number(parsed.port || 5432);
const timeoutSeconds = Number(process.env.WAIT_FOR_DB_SECONDS ?? 30);
const deadline = Date.now() + timeoutSeconds * 1000;

function canConnect() {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (connected) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(connected);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

let ready = false;
while (Date.now() < deadline) {
  if (await canConnect()) {
    ready = true;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

if (!ready) {
  console.error(
    `Database is not reachable at ${host}:${port}. Start it with "docker compose up -d db", then run "npm run dev" again.`,
  );
  process.exit(1);
}

console.log(`Database connection is ready at ${host}:${port}.`);
