const http=require('node:http');

// Expose the compiled fetch handler to Chrome, with an in-memory SQL database.
module.exports=async function hosted(){
  const {default:worker}=await import('../dist/server/index.js');
  const {database}=await import('./database.js');
  const DB=await database();
  const server=http.createServer(async(req,res)=>{
    try{
      const data=[];
      for await(const chunk of req)data.push(chunk);
      const request=new Request('http://'+req.headers.host+req.url,{
        method:req.method,headers:req.headers,body:data.length?Buffer.concat(data):undefined
      });
      const response=await worker.fetch(request,{DB});
      if(server.delayMs&&req.url==='/api')await new Promise(r=>setTimeout(r,server.delayMs));
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch(error){console.error(error);res.writeHead(500);res.end()}
  });
  server.on('close',()=>DB.close());
  return server;
};
