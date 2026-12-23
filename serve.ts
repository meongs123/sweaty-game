import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const base=join(import.meta.dirname,'game');
const types:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg'};
createServer((req,res)=>{let pathname;try{pathname=decodeURIComponent(new URL(req.url??'/', 'http://localhost').pathname)}catch{res.writeHead(400).end('Bad request');return}const path=normalize(join(base,pathname));if(!path.startsWith(base)){res.writeHead(403).end('Forbidden');return}try{if(!statSync(path).isFile())throw Error();res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream','Cache-Control':'no-store'});createReadStream(path).pipe(res)}catch{res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found')}}).listen(8080,()=>console.log('Sunset Harbor GP at http://localhost:8080'));
