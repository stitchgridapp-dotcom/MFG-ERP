'use strict';
const {Worker}=require('bullmq');
const {z}=require('zod');
const {redis}=require('../../config/redis');
const {prisma}=require('../../config/prisma');
const {logger}=require('../../config/logger');
const reminderSchema=z.object({userId:z.string().uuid(),type:z.string().min(2).max(60),title:z.string().min(1).max(160),message:z.string().min(1).max(2000),data:z.record(z.unknown()).optional()}).strict();
async function reminderProcessor(job){
 const payload=reminderSchema.parse(job.data);
 const notification=await prisma.notification.create({data:{userId:payload.userId,type:payload.type,title:payload.title,message:payload.message,data:payload.data}});
 logger.info({jobId:job.id,notificationId:notification.id,userId:payload.userId},'Reminder notification created');
 return{notificationId:notification.id};
}
function notConfigured(name){return async job=>{logger.error({jobId:job.id,queue:name},'Job processor is not configured; job will be retried then marked failed');throw new Error(name.toUpperCase().replaceAll('-','_')+'_PROCESSOR_NOT_CONFIGURED');};}
function startWorkers(){
 const handlers={'email':notConfigured('email'),'pdf':notConfigured('pdf'),'report-export':notConfigured('report-export'),'scheduled-reminders':reminderProcessor};
 return Object.entries(handlers).map(([name,processor])=>{
  const worker=new Worker(name,processor,{connection:redis,concurrency:5,limiter:{max:20,duration:1000}});
  worker.on('failed',(job,err)=>logger.error({jobId:job&&job.id,queue:name,err},'Background job failed'));
  worker.on('error',err=>logger.error({queue:name,err},'Background worker error'));
  return worker;
 });
}
module.exports={startWorkers};
