'use strict';
require('dotenv').config();
const {z}=require('zod');
const origins=z.string().min(1).refine(value=>value.split(',').every(item=>{try{const url=new URL(item.trim());return ['http:','https:'].includes(url.protocol)&&url.origin!=='null'&&url.hostname!=='*';}catch{return false;}}),'Use comma-separated valid HTTP(S) origins; wildcard is not allowed with credentials.');
const schema=z.object({
 NODE_ENV:z.enum(['development','test','production']).default('development'),
 PORT:z.coerce.number().int().min(1).max(65535).default(4000),
 API_PREFIX:z.string().regex(/^\/[a-zA-Z0-9/_-]*$/).default('/api/v1'),
 DATABASE_URL:z.string().min(1).refine(v=>/^postgres(ql)?:\/\//i.test(v),'DATABASE_URL must be PostgreSQL.'),
 JWT_ACCESS_SECRET:z.string().min(32),
 JWT_ACCESS_TTL:z.string().regex(/^([1-9][0-9]*)(s|m|h|d)$/).default('15m'),
 JWT_REFRESH_SECRET:z.string().min(32),
 JWT_REFRESH_TTL_DAYS:z.coerce.number().int().min(1).max(90).default(30),
 CORS_ORIGINS:origins.default('http://localhost:3000'),
 SOCKET_CORS_ORIGINS:origins.default('http://localhost:3000'),
 BCRYPT_ROUNDS:z.coerce.number().int().min(10).max(15).default(12),
 REDIS_URL:z.string().url().default('redis://127.0.0.1:6379'),
 TRUST_PROXY_HOPS:z.coerce.number().int().min(0).max(10).default(0),
 LOG_LEVEL:z.enum(['fatal','error','warn','info','debug','trace','silent']).default('info'),
 EMAILJS_SERVICE_ID:z.string().optional().default(''),
 EMAILJS_TEMPLATE_ID:z.string().optional().default(''),
 EMAILJS_PUBLIC_KEY:z.string().optional().default(''),
 EMAILJS_PRIVATE_KEY:z.string().optional().default(''),
 FRONTEND_URL:z.string().url().default('http://localhost:3000'),
 INVITATION_BASE_URL:z.string().url().optional(),
 INVITATION_EXPIRY_HOURS:z.coerce.number().int().min(1).max(720).default(48),
 SUPPORT_EMAIL:z.string().email().default('support@meldima.com'),
 SUPABASE_URL:z.string().optional().default(''),
 SUPABASE_ANON_KEY:z.string().optional().default(''),
 SUPABASE_SERVICE_ROLE_KEY:z.string().optional().default('')
}).superRefine((v,ctx)=>{
 if(v.JWT_ACCESS_SECRET===v.JWT_REFRESH_SECRET)ctx.addIssue({code:z.ZodIssueCode.custom,path:['JWT_REFRESH_SECRET'],message:'Access and refresh secrets must differ.'});
 if(v.API_PREFIX.length>1&&v.API_PREFIX.endsWith('/'))ctx.addIssue({code:z.ZodIssueCode.custom,path:['API_PREFIX'],message:'API_PREFIX must not end with slash.'});
 if(v.NODE_ENV==='production'){
  if(v.CORS_ORIGINS.split(',').some(x=>!x.trim().startsWith('https://')))ctx.addIssue({code:z.ZodIssueCode.custom,path:['CORS_ORIGINS'],message:'Production CORS origins must use HTTPS.'});
  if(v.SOCKET_CORS_ORIGINS.split(',').some(x=>!x.trim().startsWith('https://')))ctx.addIssue({code:z.ZodIssueCode.custom,path:['SOCKET_CORS_ORIGINS'],message:'Production Socket.IO origins must use HTTPS.'});
  let redisUrl;try{redisUrl=new URL(v.REDIS_URL);}catch{}
  if(!redisUrl||redisUrl.protocol!=='rediss:'||!redisUrl.password)ctx.addIssue({code:z.ZodIssueCode.custom,path:['REDIS_URL'],message:'Production Redis must use TLS (rediss://) and authentication.'});
  if(!/sslmode=require/i.test(v.DATABASE_URL))ctx.addIssue({code:z.ZodIssueCode.custom,path:['DATABASE_URL'],message:'Production PostgreSQL URL must require TLS (sslmode=require).'});
  if(v.TRUST_PROXY_HOPS<1)ctx.addIssue({code:z.ZodIssueCode.custom,path:['TRUST_PROXY_HOPS'],message:'Set the exact trusted reverse-proxy hop count in production.'});
  if(/replace-with|change-me|secret-secret/i.test(v.JWT_ACCESS_SECRET+' '+v.JWT_REFRESH_SECRET))ctx.addIssue({code:z.ZodIssueCode.custom,path:['JWT_ACCESS_SECRET'],message:'Replace example JWT secrets before production.'});
 }
});
const parsed=schema.safeParse(process.env);
if(!parsed.success){console.error('Environment validation failed:',parsed.error.flatten().fieldErrors);process.exit(1);}
module.exports={env:parsed.data};
