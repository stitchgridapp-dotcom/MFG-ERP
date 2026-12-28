'use strict';
require('dotenv').config();
const bcrypt=require('bcrypt');
const {PrismaClient}=require('@prisma/client');
const {DEPARTMENTS}=require('../src/common/constants/departments');
const prisma=new PrismaClient();
const PERMISSIONS=['*','users.manage','roles.manage','departments.manage','employees.manage','audit.read','sales.read','sales.write','sampling.read','sampling.write','sourcing.read','sourcing.write','inventory.read','inventory.write','production.read','production.write','quality.read','quality.write','dispatch.read','dispatch.write','accounts.read','accounts.write','hr.read','hr.write','karigar.read','karigar.write','tasks.read','tasks.write','tasks.manage','reports.read','documents.manage','approvals.read','approvals.review','notifications.read','hr.dashboard.view','hr.employees.view','hr.employees.create','hr.employees.update','hr.employees.manage','hr.employees.salary.view','hr.leaves.view','hr.leaves.create','hr.leaves.approve','hr.leaves.reject','hr.payroll.view','hr.payroll.prepare','hr.payroll.finalize','hr.departments.manage','hr.designations.manage','hr.recruitment.view','hr.recruitment.manage','hr.documents.view','hr.documents.upload','hr.documents.manage','hr.performance.view','hr.performance.manage','hr.exits.view','hr.exits.manage','hr.reports.view','hr.reports.export','hr.tasks.view','hr.tasks.create','hr.tasks.manage','hr.tasks.review','hr.notifications.view','hr.settings.manage'];
async function main(){
 const {OWNER_NAME,OWNER_EMAIL,OWNER_PASSWORD}=process.env;
 if(!OWNER_NAME||!OWNER_EMAIL||!OWNER_PASSWORD)throw new Error('Set OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD in .env before bootstrap.');
 if(OWNER_PASSWORD.length<14||!/[A-Z]/.test(OWNER_PASSWORD)||!/[a-z]/.test(OWNER_PASSWORD)||!/[0-9]/.test(OWNER_PASSWORD)||!/[^A-Za-z0-9]/.test(OWNER_PASSWORD))throw new Error('Owner password must be 14+ chars with upper, lower, number and symbol.');
 const ownerRole=await prisma.role.upsert({where:{name:'OWNER'},update:{isSystem:true},create:{name:'OWNER',description:'Company owner with full company permissions',isSystem:true}});
 for(const code of PERMISSIONS){const p=await prisma.permission.upsert({where:{code},update:{},create:{code,description:'System permission: '+code}});await prisma.rolePermission.upsert({where:{roleId_permissionId:{roleId:ownerRole.id,permissionId:p.id}},update:{},create:{roleId:ownerRole.id,permissionId:p.id}});}
 for(const code of DEPARTMENTS)await prisma.department.upsert({where:{code},update:{name:code.replaceAll('_',' ')},create:{code,name:code.replaceAll('_',' ')}});
 const email=OWNER_EMAIL.trim().toLowerCase();const passwordHash=await bcrypt.hash(OWNER_PASSWORD,Number(process.env.BCRYPT_ROUNDS||12));
 const user=await prisma.user.upsert({where:{email},update:{},create:{email,fullName:OWNER_NAME,passwordHash,status:'ACTIVE'}});
 await prisma.userRole.upsert({where:{userId_roleId:{userId:user.id,roleId:ownerRole.id}},update:{},create:{userId:user.id,roleId:ownerRole.id}});
 console.log('Owner bootstrap complete:',user.email);
}
main().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>prisma.$disconnect());
