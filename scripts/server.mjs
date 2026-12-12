import http from 'node:http';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {resolve,extname,sep,dirname,join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {readCatalog,validateQuestion,validateDay,isLocalHostname} from '../catalog.mjs';

const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png'};
export function createGameServer({root=resolve('.'),dataPath=resolve(root,'phillionkar.json')}={}){
  root=resolve(root);const token=randomBytes(32).toString('hex');let pending=Promise.resolve();
  const load=async()=>JSON.parse((await readFile(dataPath,'utf8')).replace(/^\uFEFF/,''));
  const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  function mutate(operation){
    const task=pending.then(async()=>{
      const pack=await load();readCatalog(pack);const result=operation(pack);readCatalog(pack);
      const temporary=join(dirname(dataPath),`.phillionkar-${randomUUID()}.tmp`);
      try{await writeFile(temporary,JSON.stringify(pack,null,2)+'\n',{flag:'wx'});await rename(temporary,dataPath);}finally{await unlink(temporary).catch(()=>{});}
      return result;
    });pending=task.catch(()=>{});return task;
  }
  return http.createServer(async(req,res)=>{
    try{
      let origin;try{origin=new URL(`http://${req.headers.host}`);}catch{return json(res,403,{error:'Localhost access only.'});}
      if(!isLocalHostname(origin.hostname)||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return json(res,403,{error:'Localhost access only.'});
      const pathname=decodeURIComponent(new URL(req.url,origin).pathname);
      if(pathname.startsWith('/api/admin/')){
        if(req.method==='GET'&&pathname==='/api/admin/catalog'){
          if(req.headers.origin&&req.headers.origin!==origin.origin)return json(res,403,{error:'Same-origin access only.'});
          const pack=await load();return json(res,200,{...readCatalog(pack),tiers:pack.game.tiers,token});
        }
        if(!['POST','PUT'].includes(req.method))return json(res,405,{error:'Method not allowed.'});
        if(req.headers.origin!==origin.origin||req.headers['x-admin-token']!==token)return json(res,403,{error:'Reload the localhost admin page before saving.'});
        let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1024*1024){json(res,413,{error:'The submission is too large.'});return;}chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json(res,400,{error:'Invalid JSON.'});}
        try{
          const editQuestion=pathname.match(/^\/api\/admin\/questions\/([^/]+)$/);
          if(req.method==='PUT'&&editQuestion){
            const id=editQuestion[1],question=validateQuestion(input);
            await mutate(pack=>{
              const baseIndex=pack.game.qs.findIndex((_,index)=>id===`base-${index+1}`);
              if(baseIndex>=0){pack.game.qs[baseIndex]={...pack.game.qs[baseIndex],...question};return;}
              const index=pack.questions?.findIndex(existing=>existing.id===id)??-1;
              if(index<0)throw Object.assign(new Error('This question no longer exists. Reload the question list.'),{status:404});
              pack.questions[index]={...pack.questions[index],...question,id};
            });
            return json(res,200,{question:{...question,id}});
          }
          if(req.method==='POST'&&pathname==='/api/admin/questions'){
            const question=validateQuestion(input);question.id=`q-${randomUUID()}`;
            await mutate(pack=>{pack.questions??=[];pack.questions.push(question);});
            return json(res,201,{question});
          }
          if(req.method==='POST'&&pathname==='/api/admin/days'){
            const day=await mutate(pack=>{const catalog=readCatalog(pack),day={...validateDay(input,catalog.questions,catalog.days),id:`day-${randomUUID()}`};pack.days??=[];pack.days.push(day);return day;});
            return json(res,201,{day});
          }
          return json(res,404,{error:'Unknown admin endpoint.'});
        }catch(error){return json(res,error.status??(error.code?500:400),{error:error.message});}
      }
      if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Method not allowed.'});
      const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!file.startsWith(root+sep)||pathname.split('/').some(part=>part.startsWith('.')))return json(res,403,{error:'Forbidden.'});
      const body=await readFile(pathname==='/phillionkar.json'?dataPath:file);
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:body);
    }catch(error){json(res,error.code==='ENOENT'?404:500,{error:error.code==='ENOENT'?'Not found.':'The local server could not complete this request.'});}
  });
}
