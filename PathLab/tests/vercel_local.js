// Local test server for the exact Vercel function adapters.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const routes = {
 '/api/health': require('../api/health'),
 '/api/solve': require('../api/solve'),
 '/api/large-benchmark': require('../api/large-benchmark')
};
http.createServer((req,res)=>{
  if (routes[req.url]) return routes[req.url](req,res);
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(!/^[\w.-]+$/.test(name)){res.writeHead(404);return res.end();}
  const file=path.join(__dirname,'../web',name);
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404);return res.end();}
    const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
    res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'});
    res.end(data);
  });
}).listen(8765,'127.0.0.1');
