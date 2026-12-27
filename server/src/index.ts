import { buildApp } from './app.ts';
import { config } from './config.ts';
import { migrate } from './db.ts';

await migrate();
const app = await buildApp({ logger: true });
// All interfaces, so phones on the same Wi-Fi can reach it.
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`ICON Attendance API on http://localhost:${config.port}`);
