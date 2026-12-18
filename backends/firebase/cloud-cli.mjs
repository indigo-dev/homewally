import { createInterface } from 'node:readline/promises';
import { targetFor, grantFirst } from './cloud-device.mjs';
import { serveCloud } from './cloud-serve.mjs';

const pwa = process.argv[2] === '--pwa';
const [project, number, appId, action, ...extra] = process.argv.slice(pwa ? 3 : 2);
try {
  const target = targetFor(project, number, appId);
  if (extra.length || (action && !['--admin', '--edge', '--recover'].includes(action))) throw Error('arguments');
  if (action === '--admin' || action === '--recover') {
    const input = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const previous = action === '--recover' ? (await input.question('Bisherige Admin-ID / Previous admin ID > ')).trim() : undefined;
      if (previous !== undefined && !previous) throw Error('cancelled');
      const uid = (await input.question('Geräte-ID aus HomeWally / Device ID from HomeWally > ')).trim();
      const confirm = await input.question(
        project + ' · ' + uid + '\nErstes Admin-Gerät freigeben / Approve first admin device [ADMIN] > ',
      );
      if (confirm !== 'ADMIN') throw Error('cancelled');
      if (
        previous &&
        (await input.question('Bisheriges Gerät sperren und Admin ersetzen / Revoke old device and replace admin [RECOVER] > ')) !==
          'RECOVER'
      )
        throw Error('cancelled');
      await grantFirst(target, uid, undefined, previous);
      console.log('Freigegeben / Approved');
    } finally {
      input.close();
    }
  } else {
    const server = await serveCloud(target, { pwa });
    console.log('HomeWally · ' + project);
    server.printUrls();
    if (action === '--edge') {
      try {
        const { openProfile } = await import('./cloud-serve.mjs');
        const context = await openProfile({ pwa });
        context.once('close', () => void server.close());
      } catch (error) {
        await server.close();
        throw error;
      }
    }
  }
} catch (e) {
  console.error(
    'Abbruch / Stopped · ' +
      (['arguments', 'target', 'uid', 'cancelled', 'occupied', 'identity', 'login', 'inventory', 'config', 'api', 'commit'].includes(
        e.message,
      )
        ? e.message
        : 'connection'),
  );
  process.exitCode = 1;
}
