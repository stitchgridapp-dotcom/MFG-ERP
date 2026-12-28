'use strict';
const {Server}=require('socket.io');
const {verifyAccessToken}=require('../../services/token.service');
const {env}=require('../../config/env');
const {prisma}=require('../../config/prisma');
function attachSocket(server){
 const io=new Server(server,{cors:{origin:env.SOCKET_CORS_ORIGINS.split(',').map(v=>v.trim()),credentials:true},transports:['websocket','polling'],maxHttpBufferSize:1e6});
 io.use(async(socket,next)=>{
  try{
   const token=socket.handshake.auth&&socket.handshake.auth.token;if(!token)return next(new Error('Authentication required'));
   const claims=verifyAccessToken(token);if(claims.type!=='access'||!claims.sub||!claims.sid)return next(new Error('Invalid token'));
   const session=await prisma.refreshSession.findFirst({where:{id:claims.sid,userId:claims.sub,revokedAt:null,expiresAt:{gt:new Date()}},select:{user:{select:{status:true,userRoles:{select:{role:{select:{name:true,permissions:{select:{permission:{select:{code:true}}}}}}}}}}}});
   if(!session||session.user.status!=='ACTIVE')return next(new Error('Session revoked or disabled'));
   const roles=session.user.userRoles.map(x=>x.role.name);const permissions=[...new Set(session.user.userRoles.flatMap(x=>x.role.permissions.map(p=>p.permission.code)))];
   socket.data.auth={userId:claims.sub,roles,permissions,sessionId:claims.sid,expiresAt:claims.exp*1000};return next();
  }catch{return next(new Error('Invalid or expired token'));}
 });
 io.on('connection',socket=>{
  const {userId,sessionId,expiresAt}=socket.data.auth;socket.join('user:'+userId);
  let checking=false;
  const sessionTimer=setInterval(async()=>{
   if(checking)return;checking=true;
   try{const active=await prisma.refreshSession.findFirst({where:{id:sessionId,userId,revokedAt:null,expiresAt:{gt:new Date()}},select:{user:{select:{status:true}}}});if(!active||active.user.status!=='ACTIVE')socket.disconnect(true);}
   catch{socket.disconnect(true);}
   finally{checking=false;}
  },30000);
  const expiryTimer=setTimeout(()=>socket.disconnect(true),Math.max(0,expiresAt-Date.now()));
  socket.once('disconnect',()=>{clearInterval(sessionTimer);clearTimeout(expiryTimer);});
 });
 return io;
}
module.exports={attachSocket};
