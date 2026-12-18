import { inventory } from './template.mjs';
try {
  if ((await inventory()).missing.length) throw Error();
} catch {
  console.error('HomeWally · npm run backend:setup -- --local plan --project demo-homewally-pilot --region europe-west3');
  process.exitCode = 2;
}
