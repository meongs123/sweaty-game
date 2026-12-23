import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const root=fileURLToPath(new URL('.',import.meta.url));
const out=process.env.MAKEFUN_OUTPUT_DIR??'/output';
mkdirSync(out,{recursive:true});
cpSync(join(root,'game'),join(out,'game'),{recursive:true});
mkdirSync(join(out,'screenshots'),{recursive:true});
if(existsSync(join(root,'screenshots')))cpSync(join(root,'screenshots'),join(out,'screenshots'),{recursive:true});
if(!existsSync(join(root,'screenshots'))||!existsSync(join(root,'screenshots','1.jpg'))){
  console.error('main.ts: game copied; add 3 or 4 PNG/JPEG images to screenshots/ to build dossier.json');
  process.exitCode=1;
}else{
  const caps:DossierCaps={text_max_bytes:163840,screenshots:{max:4,max_bytes:262144},game_max_files:993,game_max_bytes:50331648,game_path_max_bytes:1000};
  writeFileSync(join(out,'dossier.json'),buildDossier(out,caps));
}
