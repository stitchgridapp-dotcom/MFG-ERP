'use strict';
const bcrypt=require('bcrypt');
const {prisma}=require('../../config/prisma');
const {env}=require('../../config/env');
const {createInvitation}=require('../auth/auth-actions.service');
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const userSafe={id:true,email:true,fullName:true,phone:true,status:true,lastLoginAt:true,createdAt:true,userRoles:{select:{role:{select:{id:true,name:true}}}},employee:{select:{id:true,employeeCode:true,designation:true,department:{select:{id:true,name:true,code:true}}}}};
async function audit(tx,actorUserId,action,entityType,entityId,before,after,req){return tx.auditLog.create({data:{actorUserId,action,entityType,entityId,before,after,ipAddress:req&&req.ip,userAgent:req&&String(req.get('user-agent')||'').slice(0,500)||null}});}
const SENSITIVE_PERMISSIONS=new Set(['users.manage','roles.manage','departments.manage','employees.manage','audit.read','accounts.write','hr.write','approvals.review','documents.manage','tasks.manage']);
async function isOwnerUser(actorUserId,db=prisma){const role=await db.role.findUnique({where:{name:'OWNER'},select:{id:true,isSystem:true}});if(!role||!role.isSystem)return false;return !!(await db.userRole.findUnique({where:{userId_roleId:{userId:actorUserId,roleId:role.id}},select:{userId:true}}));}
async function assertOwner(actorUserId,db=prisma){if(!await isOwnerUser(actorUserId,db))throw fail('Only the company OWNER can manage privileged access.',403);}
function roleHasSensitivePermissions(role){return role.name==='OWNER'||role.permissions.some(rp=>SENSITIVE_PERMISSIONS.has(rp.permission.code));}
async function listUsers(){return prisma.user.findMany({select:userSafe,orderBy:{createdAt:'desc'}});}
async function createUser(actorUserId,input,req){
 const roleIds=[...new Set(input.roleIds)];const roles=await prisma.role.findMany({where:{id:{in:roleIds}},include:{permissions:{include:{permission:true}}}});if(roles.length!==roleIds.length)throw fail('One or more roles are invalid.',422);if(roles.some(role=>roleHasSensitivePermissions(role)&&role.name!=='HR'))await assertOwner(actorUserId);
 if(input.activateImmediately&&env.NODE_ENV==='production')throw fail('Direct account activation is disabled in production. Use the invitation workflow.',403);
 const passwordHash=await bcrypt.hash(input.initialPassword,env.BCRYPT_ROUNDS);
 const created=await prisma.$transaction(async tx=>{
  const user=await tx.user.create({data:{email:input.email,fullName:input.fullName,phone:input.phone||null,passwordHash,status:input.activateImmediately?'ACTIVE':'INVITED'}});
  if(roleIds.length)await tx.userRole.createMany({data:roleIds.map(roleId=>({userId:user.id,roleId})),skipDuplicates:true});
  await audit(tx,actorUserId,'CREATE','User',user.id,null,{email:user.email,fullName:user.fullName,status:user.status},req);
  return tx.user.findUnique({where:{id:user.id},select:userSafe});
 });
 if(!input.activateImmediately)await createInvitation(created.id);
 return created;
}
async function updateUser(actorUserId,userId,input,req){
 const before=await prisma.user.findUnique({where:{id:userId},select:userSafe});if(!before)throw fail('User not found.',404);
 const actorIsOwner=await isOwnerUser(actorUserId);
 if(!actorIsOwner&&before.userRoles.some(x=>['OWNER','ADMIN'].includes(x.role.name)))throw fail('Only the OWNER can modify OWNER or ADMIN accounts.',403);
 if(before.id===actorUserId&&input.status==='DISABLED')throw fail('You cannot disable your own account.',409);
 if(input.status==='ACTIVE'&&before.userRoles.some(x=>x.role.name==='OWNER'))await assertOwner(actorUserId);
 if(input.status==='DISABLED'&&before.userRoles.some(x=>x.role.name==='OWNER')){await assertOwner(actorUserId);const ownerRole=await prisma.role.findUnique({where:{name:'OWNER'},select:{id:true}});const owners=ownerRole?await prisma.userRole.count({where:{roleId:ownerRole.id,user:{status:'ACTIVE'}}}):0;if(owners<=1)throw fail('The last active OWNER account cannot be disabled.',409);}
 return prisma.$transaction(async tx=>{
  const result=await tx.user.update({where:{id:userId},data:input,select:userSafe});
  if(input.status==='DISABLED')await tx.refreshSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}});
  await audit(tx,actorUserId,'UPDATE','User',userId,{fullName:before.fullName,phone:before.phone,status:before.status},{fullName:result.fullName,phone:result.phone,status:result.status},req);
  return result;
 });
}
async function assignUserRoles(actorUserId,userId,roleIds,req){
 const unique=[...new Set(roleIds)];
 return prisma.$transaction(async tx=>{
  const user=await tx.user.findUnique({where:{id:userId},select:{id:true,userRoles:{select:{role:{select:{name:true}}}}}});if(!user)throw fail('User not found.',404);
  const actorIsOwner=await isOwnerUser(actorUserId,tx);if(!actorIsOwner&&user.userRoles.some(x=>['OWNER','ADMIN'].includes(x.role.name)))throw fail('Only the OWNER can change OWNER or ADMIN role assignments.',403);
  const roles=await tx.role.findMany({where:{id:{in:unique}},include:{permissions:{include:{permission:true}}}});if(roles.length!==unique.length)throw fail('One or more roles are invalid.',422);if(!actorIsOwner&&roles.some(r=>['OWNER','ADMIN'].includes(r.name)))throw fail('Only the OWNER can assign OWNER or ADMIN roles.',403);if(roles.some(role=>roleHasSensitivePermissions(role)&&role.name!=='HR'))await assertOwner(actorUserId,tx);
  const current=await tx.userRole.findMany({where:{userId},select:{role:{select:{name:true}}}});if(current.some(x=>x.role.name==='OWNER')){await assertOwner(actorUserId,tx);if(!unique.some(id=>roles.some(r=>r.id===id&&r.name==='OWNER'))){const ownerRole=await tx.role.findUnique({where:{name:'OWNER'},select:{id:true}});const owners=ownerRole?await tx.userRole.count({where:{roleId:ownerRole.id,user:{status:'ACTIVE'}}}):0;if(owners<=1)throw fail('Cannot remove the last active OWNER.',409);}}
  await tx.userRole.deleteMany({where:{userId}});
  if(unique.length)await tx.userRole.createMany({data:unique.map(roleId=>({userId,roleId})),skipDuplicates:true});
  await audit(tx,actorUserId,'UPDATE','UserRole',userId,null,{roleIds:unique},req);
  return tx.user.findUnique({where:{id:userId},select:userSafe});
 });
}
async function listRoles(){return prisma.role.findMany({include:{permissions:{include:{permission:true}}},orderBy:{name:'asc'}});}
async function createRole(actorUserId,input,req){
 const codes=[...new Set(input.permissionCodes)];if(codes.includes('*'))throw fail('Wildcard is reserved for OWNER.',403);if(codes.some(code=>SENSITIVE_PERMISSIONS.has(code)))await assertOwner(actorUserId);
 const permissions=await prisma.permission.findMany({where:{code:{in:codes}}});if(permissions.length!==codes.length)throw fail('Unknown permission code.',422);
 return prisma.$transaction(async tx=>{
  const role=await tx.role.create({data:{name:input.name,description:input.description||null}});
  if(permissions.length)await tx.rolePermission.createMany({data:permissions.map(p=>({roleId:role.id,permissionId:p.id}))});
  await audit(tx,actorUserId,'CREATE','Role',role.id,null,{name:role.name,permissionCodes:codes},req);
  return tx.role.findUnique({where:{id:role.id},include:{permissions:{include:{permission:true}}}});
 });
}
async function updateRole(actorUserId,roleId,input,req){
 const before=await prisma.role.findUnique({where:{id:roleId}});if(!before)throw fail('Role not found.',404);
 if(before.isSystem&&input.name&&input.name!==before.name)throw fail('System role name cannot be changed.',409);
 if(before.name==='OWNER')await assertOwner(actorUserId);
 return prisma.$transaction(async tx=>{const role=await tx.role.update({where:{id:roleId},data:input});await audit(tx,actorUserId,'UPDATE','Role',roleId,{name:before.name,description:before.description},input,req);return tx.role.findUnique({where:{id:roleId},include:{permissions:{include:{permission:true}}}});});
}
async function setRolePermissions(actorUserId,roleId,permissionCodes,req){
 const codes=[...new Set(permissionCodes)];if(codes.some(code=>SENSITIVE_PERMISSIONS.has(code)))await assertOwner(actorUserId);const permissions=await prisma.permission.findMany({where:{code:{in:codes}}});if(permissions.length!==codes.length)throw fail('Unknown permission code.',422);
 return prisma.$transaction(async tx=>{
  const role=await tx.role.findUnique({where:{id:roleId}});if(!role)throw fail('Role not found.',404);
  if(codes.includes('*')&&!(role.isSystem&&role.name==='OWNER'))throw fail('Wildcard is reserved for OWNER.',403);
  if(role.isSystem&&role.name==='OWNER'){await assertOwner(actorUserId,tx);if(!codes.includes('*'))throw fail('OWNER must retain full access.',409);}
  await tx.rolePermission.deleteMany({where:{roleId}});
  if(permissions.length)await tx.rolePermission.createMany({data:permissions.map(p=>({roleId,permissionId:p.id}))});
  await audit(tx,actorUserId,'UPDATE','RolePermission',roleId,null,{permissionCodes:codes},req);
  return tx.role.findUnique({where:{id:roleId},include:{permissions:{include:{permission:true}}}});
 });
}
async function deleteRole(actorUserId,roleId,req){
 return prisma.$transaction(async tx=>{const role=await tx.role.findUnique({where:{id:roleId}});if(!role)throw fail('Role not found.',404);if(role.isSystem)throw fail('System roles cannot be deleted.',409);await tx.role.delete({where:{id:roleId}});await audit(tx,actorUserId,'DELETE','Role',roleId,{name:role.name},null,req);return{id:roleId};});
}
async function listEmployees(){return prisma.employee.findMany({include:{department:{select:{id:true,code:true,name:true}},user:{select:{id:true,email:true,status:true}}},orderBy:{createdAt:'desc'},take:500});}
async function createEmployee(actorUserId,input,req){return prisma.$transaction(async tx=>{const department=await tx.department.findFirst({where:{id:input.departmentId,isActive:true}});if(!department)throw fail('Active department not found.',422);if(input.userId){const user=await tx.user.findUnique({where:{id:input.userId},select:{id:true}});if(!user)throw fail('Linked login user not found.',422);}const employee=await tx.employee.create({data:input,include:{department:true,user:{select:{id:true,email:true,status:true}}}});await audit(tx,actorUserId,'CREATE','Employee',employee.id,null,{employeeCode:employee.employeeCode,fullName:employee.fullName,departmentId:employee.departmentId},req);return employee;});}
async function updateEmployee(actorUserId,id,input,req){return prisma.$transaction(async tx=>{const before=await tx.employee.findUnique({where:{id}});if(!before)throw fail('Employee not found.',404);if(input.departmentId){const d=await tx.department.findFirst({where:{id:input.departmentId,isActive:true}});if(!d)throw fail('Active department not found.',422);}if(input.userId){const user=await tx.user.findUnique({where:{id:input.userId},select:{id:true}});if(!user)throw fail('Linked login user not found.',422);}const after=await tx.employee.update({where:{id},data:input,include:{department:true,user:{select:{id:true,email:true,status:true}}}});await audit(tx,actorUserId,'UPDATE','Employee',id,{fullName:before.fullName,departmentId:before.departmentId,status:before.status},{fullName:after.fullName,departmentId:after.departmentId,status:after.status},req);return after;});}
async function listPermissions(){return prisma.permission.findMany({orderBy:{code:'asc'}});}
async function listAuditLogs(page=1,pageSize=50){const rawPage=Number(page);const rawSize=Number(pageSize);const p=Number.isSafeInteger(rawPage)&&rawPage>0?Math.min(rawPage,100000):1;const size=Number.isSafeInteger(rawSize)&&rawSize>0?Math.min(rawSize,100):50;const [items,total]=await prisma.$transaction([prisma.auditLog.findMany({orderBy:{createdAt:'desc'},skip:(p-1)*size,take:size,include:{actor:{select:{id:true,fullName:true,email:true}}}}),prisma.auditLog.count()]);return{items,total,page:p,pageSize:size,totalPages:Math.ceil(total/size)};}
async function listDepartments(){return prisma.department.findMany({orderBy:{name:'asc'}});}
async function createDepartment(actorUserId,input,req){return prisma.$transaction(async tx=>{const d=await tx.department.create({data:input});await audit(tx,actorUserId,'CREATE','Department',d.id,null,input,req);return d;});}
async function updateDepartment(actorUserId,id,input,req){return prisma.$transaction(async tx=>{const before=await tx.department.findUnique({where:{id}});if(!before)throw fail('Department not found.',404);const after=await tx.department.update({where:{id},data:input});await audit(tx,actorUserId,'UPDATE','Department',id,{name:before.name,isActive:before.isActive},input,req);return after;});}
async function resendInvitation(userId){await createInvitation(userId);return {message:'Invitation email sent.'};}
module.exports={listUsers,createUser,updateUser,assignUserRoles,listRoles,createRole,updateRole,setRolePermissions,deleteRole,listPermissions,listAuditLogs,listEmployees,createEmployee,updateEmployee,listDepartments,createDepartment,updateDepartment,resendInvitation};
