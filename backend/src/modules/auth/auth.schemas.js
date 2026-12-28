'use strict';
const {z}=require('zod');
const loginSchema=z.object({email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),password:z.string().min(1).max(128)}).strict();
const refreshSchema=z.object({refreshToken:z.string().min(20).max(4096)}).strict();
const emailSchema=z.object({email:z.string().trim().email().max(254).transform(v=>v.toLowerCase())}).strict();
const actionTokenSchema=z.object({token:z.string().min(40).max(256),password:z.string().min(14).max(128).regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).+$/)}).strict();
module.exports={loginSchema,refreshSchema,emailSchema,actionTokenSchema};
