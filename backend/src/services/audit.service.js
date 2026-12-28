'use strict';
const {prisma}=require('../config/prisma');
async function recordAudit({actorUserId,action,entityType,entityId,before,after,ipAddress,userAgent}){
 if(!action||!entityType)throw new Error('Audit event requires action and entityType');
 if(actorUserId){const actor=await prisma.user.findUnique({where:{id:actorUserId},select:{id:true}});if(!actor)throw new Error('Audit actor does not exist');}
 return prisma.auditLog.create({data:{actorUserId:actorUserId||null,action,entityType,entityId:entityId||null,before,after,ipAddress:ipAddress||null,userAgent:userAgent||null}});
}
module.exports={recordAudit};
