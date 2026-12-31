'use strict';
const crypto=require('node:crypto');
const bcrypt=require('bcrypt');
const {prisma}=require('../../config/prisma');
const {env}=require('../../config/env');
const {signAccessToken,signRefreshToken,verifyRefreshToken}=require('../../services/token.service');
const hashToken=token=>crypto.createHash('sha256').update(token).digest('hex');
const DUMMY_PASSWORD_HASH=bcrypt.hashSync('not-a-real-user-password',env.BCRYPT_ROUNDS);
const includeAuth={userRoles:{include:{role:{include:{permissions:{include:{permission:true}}}}}},employee:{select:{id:true,employeeCode:true,department:{select:{id:true,code:true,name:true}}}}};
const fail=(message,statusCode=401)=>Object.assign(new Error(message),{statusCode});
function claimsFor(user){const roles=user.userRoles.map(x=>x.role.name);const permissions=[...new Set(user.userRoles.flatMap(x=>x.role.permissions.map(p=>p.permission.code)))];return{roles,permissions};}
async function createSession(tx,user,req){
 const {roles,permissions}=claimsFor(user);const sessionId=crypto.randomUUID();const base={sub:user.id,roles,permissions};
 const accessToken=signAccessToken({...base,sid:sessionId,type:'access'});const refreshToken=signRefreshToken(base,sessionId);
 await tx.refreshSession.create({data:{id:sessionId,userId:user.id,tokenHash:hashToken(refreshToken),expiresAt:new Date(Date.now()+env.JWT_REFRESH_TTL_DAYS*86400000),userAgent:String(req.get('user-agent')||'').slice(0,500)||null,ipAddress:req.ip}});
 await tx.auditLog.create({data:{actorUserId:user.id,action:'LOGIN',entityType:'User',entityId:user.id,ipAddress:req.ip,userAgent:String(req.get('user-agent')||'').slice(0,500)||null}});
 return{accessToken,refreshToken,tokenType:'Bearer',expiresIn:env.JWT_ACCESS_TTL,user:{id:user.id,fullName:user.fullName,email:user.email,departmentCode:user.employee?.department?.code||null,departmentName:user.employee?.department?.name||null,roles,permissions}};
}
async function getCurrentUser(userId){
 const user=await prisma.user.findUnique({where:{id:userId},include:includeAuth});
 if(!user||user.status!=='ACTIVE')throw fail('Active ERP user profile not found',403);
 const {roles,permissions}=claimsFor(user);
 return {id:user.id,fullName:user.fullName,email:user.email,departmentCode:user.employee?.department?.code||null,departmentName:user.employee?.department?.name||null,roles,permissions};
}
async function login(input,req){
 const user=await prisma.user.findUnique({where:{email:input.email},include:includeAuth});
 const valid=await bcrypt.compare(input.password,user?user.passwordHash:DUMMY_PASSWORD_HASH);
 if(user?.supabaseAuthId)throw fail('This account uses Supabase authentication. Please sign in again or check your connection.',401);
 if(!user||user.status!=='ACTIVE'||!valid)throw fail('Invalid email or password');
 await prisma.user.update({where:{id:user.id},data:{lastLoginAt:new Date()}});
 return prisma.$transaction(tx=>createSession(tx,user,req));
}
async function refresh(raw,req){
 let claims;try{claims=verifyRefreshToken(raw);}catch{throw fail('Invalid or expired refresh token');}
 if(claims.type!=='refresh'||!claims.jti||!claims.sub)throw fail('Invalid refresh token');
 const outcome=await prisma.$transaction(async tx=>{
  const old=await tx.refreshSession.findUnique({where:{id:claims.jti}});
  if(!old||old.tokenHash!==hashToken(raw)||old.userId!==claims.sub)return{reused:false,result:null};
  if(old.revokedAt||old.expiresAt<=new Date()){
   if(old.revokedAt)await tx.refreshSession.updateMany({where:{userId:old.userId,revokedAt:null},data:{revokedAt:new Date()}});
   return{reused:Boolean(old.revokedAt),result:null};
  }
  const user=await tx.user.findUnique({where:{id:claims.sub},include:includeAuth});
  if(!user||user.status!=='ACTIVE')return{reused:false,result:null};
  const changed=await tx.refreshSession.updateMany({where:{id:old.id,revokedAt:null},data:{revokedAt:new Date()}});
  if(changed.count!==1){await tx.refreshSession.updateMany({where:{userId:old.userId,revokedAt:null},data:{revokedAt:new Date()}});return{reused:true,result:null};}
  return{reused:false,result:await createSession(tx,user,req)};
 });
 if(outcome.reused)throw fail('Refresh token reuse detected. All sessions were revoked.');
 if(!outcome.result)throw fail('Refresh token is no longer valid');
 return outcome.result;
}
async function logout(raw){
 try{const claims=verifyRefreshToken(raw);if(claims.jti)await prisma.$transaction(async tx=>{
  const changed=await tx.refreshSession.updateMany({where:{id:claims.jti,userId:claims.sub,revokedAt:null},data:{revokedAt:new Date()}});
  if(changed.count===1)await tx.auditLog.create({data:{actorUserId:claims.sub,action:'LOGOUT',entityType:'User',entityId:claims.sub}});
 });}catch{/* logout is intentionally idempotent */}
}
module.exports={login,refresh,logout,getCurrentUser};
