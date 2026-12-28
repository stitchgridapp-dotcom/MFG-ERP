'use strict';
function requirePermission(permission){return(req,res,next)=>{
 if(!req.auth)return res.status(401).json({success:false,message:'Authentication required'});
 if(!req.auth.permissions.includes(permission)&&!req.auth.permissions.includes('*'))return res.status(403).json({success:false,message:'Insufficient permission'});
 return next();
};}
module.exports={requirePermission};
