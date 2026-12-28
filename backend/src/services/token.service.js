'use strict';
const jwt=require('jsonwebtoken');
const {env}=require('../config/env');
const options={issuer:'meldima-api',audience:'meldima-client',algorithm:'HS256'};
function signAccessToken(payload){return jwt.sign(payload,env.JWT_ACCESS_SECRET,{...options,expiresIn:env.JWT_ACCESS_TTL});}
function signRefreshToken(payload,jti){return jwt.sign({...payload,jti,type:'refresh'},env.JWT_REFRESH_SECRET,{...options,expiresIn:env.JWT_REFRESH_TTL_DAYS+'d'});}
function verifyAccessToken(token){return jwt.verify(token,env.JWT_ACCESS_SECRET,{...options,algorithms:['HS256']});}
function verifyRefreshToken(token){return jwt.verify(token,env.JWT_REFRESH_SECRET,{...options,algorithms:['HS256']});}
module.exports={signAccessToken,signRefreshToken,verifyAccessToken,verifyRefreshToken};
