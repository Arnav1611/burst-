import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { startServer } from './server';

const root = resolve(__dirname, '../..');
const seconds = (name: string) => {
  const value = Number(process.env[name]);
  return value > 0 ? value * 1000 : undefined;
};
const turn = seconds('TURN_SECONDS');

startServer({
  port: Number(process.env.PORT ?? 8787),
  dataDir: resolve(root, process.env.DATA_DIR ?? 'data'),
  webDir: resolve(root, 'dist'),
  timings: turn ? { turn } : undefined,
  clientIpHeader: process.env.CLIENT_IP_HEADER,
  trustProxy: process.env.TRUST_PROXY === '1',
}).then(
  (server) => {
    console.log(`Burst is running at http://localhost:${server.port}`);
    for (const address of Object.values(networkInterfaces()).flat())
      if (address?.family === 'IPv4' && !address.internal)
        console.log(`On the same Wi-Fi: http://${address.address}:${server.port}`);
    const stop = () => void server.stop().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  },
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
