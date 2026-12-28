'use strict';
const {logger}=require('../config/logger');
function notFoundHandler(req,res){res.status(404).json({success:false,message:'Route not found',requestId:req.requestId});}
function errorHandler(err,req,res,next){
 if(res.headersSent)return next(err);
 let status=Number(err.statusCode||err.status||500);
 if(err.name==='ZodError')status=400;
 if(err.code==='P2002')status=409;
 if(err.code==='P2025')status=404;
 if(err.code==='P2003')status=422;
 const code=status>=400&&status<=599?status:500;
 logger.error({err,requestId:req.requestId,method:req.method,path:req.originalUrl},'request failed');
 const message=code>=500?'Internal server error':err.name==='ZodError'?'Invalid request data':err.code==='P2002'?'A record with these details already exists.':err.code==='P2003'?'Related record is invalid.':err.message;
 res.status(code).json({success:false,message,requestId:req.requestId});
}
module.exports={notFoundHandler,errorHandler};
