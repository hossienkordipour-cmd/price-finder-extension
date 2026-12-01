import {cp, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {contactFiles} from './tutorial-files.mjs';

const output = fileURLToPath(new URL('../dist/contact/', import.meta.url));
for (const [name, source] of contactFiles) {
  const target = path.join(output, name);
  await mkdir(path.dirname(target), {recursive: true});
  await cp(source, target);
}
console.log('Contact page built at ' + output);
