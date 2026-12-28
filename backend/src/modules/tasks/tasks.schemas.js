'use strict';
const {z}=require('zod');
const id=z.string().uuid();
const createTask=z.object({title:z.string().trim().min(2).max(160),description:z.string().trim().max(4000).optional().nullable(),departmentId:id.optional().nullable(),assigneeId:id,dueAt:z.coerce.date().optional().nullable(),priority:z.enum(['LOW','NORMAL','HIGH','URGENT']).default('NORMAL')}).strict();
const updateTask=z.object({title:z.string().trim().min(2).max(160).optional(),description:z.string().trim().max(4000).nullable().optional(),departmentId:id.nullable().optional(),assigneeId:id.optional(),dueAt:z.coerce.date().nullable().optional(),priority:z.enum(['LOW','NORMAL','HIGH','URGENT']).optional(),status:z.enum(['TODO','IN_PROGRESS','BLOCKED','DONE','CANCELLED']).optional()}).strict().refine(v=>Object.keys(v).length>0);
module.exports={id,createTask,updateTask};
