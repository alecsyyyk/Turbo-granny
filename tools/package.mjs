// Împachetează aplicația într-un program Windows: dist/Turbo Granny-win32-x64/Turbo Granny.exe
// (cu iconița ei). Rulează:  npm run package
import { packager } from '@electron/packager';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const [appPath] = await packager({
  dir: ROOT,
  name: 'Turbo Granny',
  executableName: 'Turbo Granny',
  out: path.join(ROOT, 'dist'),
  overwrite: true,
  platform: 'win32',
  arch: 'x64',
  icon: path.join(ROOT, 'assets', 'icon.ico'),
  // scriptul de muzică e rulat de PowerShell, deci trebuie să stea în afara arhivei app.asar
  asar: { unpack: '**/media-watch.ps1' },
  // doar ce trebuie ca să ruleze (fără unelte de desen, imagini de design etc.)
  ignore: [/^\/design($|\/)/, /^\/tools($|\/)/, /^\/dist($|\/)/, /^\/preview\.html$/, /^\/README\.md$/, /^\/\.git/],
  appCopyright: 'Proiect fan, non-comercial',
  win32Metadata: {
    ProductName: 'Turbo Granny',
    FileDescription: 'Turbo Granny desktop pet',
    CompanyName: 'Turbo Granny',
  },
});

console.log('Gata:', path.join(appPath, 'Turbo Granny.exe'));
