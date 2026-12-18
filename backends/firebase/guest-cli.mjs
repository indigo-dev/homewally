import { serveGuest, openProfile } from './cloud-serve.mjs';
const server = await serveGuest();
server.printUrls();
if (process.argv.includes('--edge')) {
  try {
    const context = await openProfile({ guest: true });
    context.once('close', () => void server.close());
  } catch (error) {
    await server.close();
    throw error;
  }
}
