import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const example = new URL('../../apps/example/', import.meta.url);
const require = createRequire(new URL('package.json', example));

export async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      })
  };
}

export async function startExampleServer() {
  const app = require('next')({ dir: fileURLToPath(example), dev: false });
  try {
    await app.prepare();
    const server = await listen(createServer(app.getRequestHandler()));
    return {
      origin: server.origin,
      async close() {
        try {
          await server.close();
        } finally {
          await app.close();
        }
      }
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}
