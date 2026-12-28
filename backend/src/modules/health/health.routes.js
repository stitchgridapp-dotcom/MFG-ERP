'use strict';
const express=require('express');const {prisma}=require('../../config/prisma');const {redis,connectRedis}=require('../../config/redis');
const router=express.Router();
router.get('/',async(req,res,next)=>{try{
 await prisma.$queryRaw`SELECT 1`;let cache='unavailable';try{await connectRedis();await redis.ping();cache='connected';}catch{}
 const status=cache==='connected'?'ok':'degraded';
 res.status(status==='ok'?200:503).json({success:status==='ok',status,service:'meldima-api',dependencies:{database:'connected',redis:cache},timestamp:new Date().toISOString()});
}catch(e){e.statusCode=503;next(e);}});
module.exports=router;
