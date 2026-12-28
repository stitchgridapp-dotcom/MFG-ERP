'use strict';
const express=require('express');
const cors=require('cors');
const helmet=require('helmet');
const { rateLimit } = require('express-rate-limit');
const pinoHttp=require('pino-http');
const swaggerUi=require('swagger-ui-express');
const {env}=require('./config/env');
const {logger}=require('./config/logger');
const {requestContext}=require('./middleware/request-context');
const authRoutes=require('./modules/auth/auth.controller');
const healthRoutes=require('./modules/health/health.routes');
const managementRoutes=require('./modules/management/management.routes');
const taskRoutes=require('./modules/tasks/tasks.routes');
const salesRoutes=require('./modules/sales/sales.routes');
const erpRoutes=require('./modules/erp/erp.routes');
const hrRoutes=require('./modules/hr/hr.routes');
const {notFoundHandler,errorHandler}=require('./middleware/error-handler');
const app=express();
const openApi={openapi:'3.0.3',info:{title:'Meldima MFG ERP API',version:'1.0.0'},servers:[{url:env.API_PREFIX}],components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'}}},paths:{
 '/health':{get:{summary:'Health and dependency check',responses:{'200':{description:'Healthy'},'503':{description:'Dependency unavailable'}}}},
 '/auth/login':{post:{summary:'Login',responses:{'200':{description:'Session created'},'401':{description:'Invalid credentials'}}}},
 '/auth/refresh':{post:{summary:'Rotate refresh token',responses:{'200':{description:'Session rotated'},'401':{description:'Invalid refresh token'}}}},
 '/auth/logout':{post:{summary:'Revoke refresh token',responses:{'200':{description:'Logged out'}}}},
 '/management/users':{get:{summary:'List company users',security:[{bearerAuth:[]} ]},post:{summary:'Create company user',security:[{bearerAuth:[]}]}},
 '/management/employees':{get:{summary:'List employees',security:[{bearerAuth:[]} ]},post:{summary:'Create employee',security:[{bearerAuth:[]}]}},
 '/management/employees/{id}':{patch:{summary:'Update employee',security:[{bearerAuth:[]}]}},
 '/management/users/{id}':{patch:{summary:'Update company user',security:[{bearerAuth:[]}]}},
 '/management/users/{id}/roles':{put:{summary:'Assign roles to user',security:[{bearerAuth:[]}]}},
 '/management/roles':{get:{summary:'List roles',security:[{bearerAuth:[]} ]},post:{summary:'Create role',security:[{bearerAuth:[]}]}},
 '/management/roles/{id}':{patch:{summary:'Update role',security:[{bearerAuth:[]}]},delete:{summary:'Delete non-system role',security:[{bearerAuth:[]}]}},
 '/management/roles/{id}/permissions':{put:{summary:'Replace role permissions',security:[{bearerAuth:[]}]}},
 '/management/permissions':{get:{summary:'List available permissions',security:[{bearerAuth:[]}]}},
 '/management/departments':{get:{summary:'List departments',security:[{bearerAuth:[]} ]},post:{summary:'Create department',security:[{bearerAuth:[]}]}},
 '/management/departments/{id}':{patch:{summary:'Update department',security:[{bearerAuth:[]}]}},
 '/management/audit-logs':{get:{summary:'List audit events',security:[{bearerAuth:[]}] }},
 '/tasks':{get:{summary:'List permitted daily tasks',security:[{bearerAuth:[]}]},post:{summary:'Create daily task',security:[{bearerAuth:[]}] }},
 '/tasks/{id}':{patch:{summary:'Update daily task',security:[{bearerAuth:[]}]}},
 '/sales/clients':{get:{summary:'List clients',security:[{bearerAuth:[]}]},post:{summary:'Create client',security:[{bearerAuth:[]}]}},
 '/sales/clients/{id}':{patch:{summary:'Update client',security:[{bearerAuth:[]}]}},
 '/sales/orders':{get:{summary:'List sales orders',security:[{bearerAuth:[]}]},post:{summary:'Create sales order',security:[{bearerAuth:[]}]}},
 '/sales/orders/{id}':{patch:{summary:'Update sales order',security:[{bearerAuth:[]}]}}
}};
app.disable('x-powered-by');
app.set('trust proxy',env.TRUST_PROXY_HOPS);
app.use(requestContext);
app.use(pinoHttp({logger,genReqId:req=>req.requestId,redact:['req.headers.authorization','req.headers.cookie']}));
app.use(helmet());
app.use(cors({origin:env.CORS_ORIGINS.split(',').map(v=>v.trim()),credentials:true}));
app.use(express.json({limit:'1mb'}));
app.use(express.urlencoded({extended:false,limit:'1mb'}));
app.use(rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:'draft-8',legacyHeaders:false}));
app.get('/',(req,res)=>res.json({success:true,message:'Meldima MFG ERP API'}));
if(env.NODE_ENV!=='production'){
 app.use(env.API_PREFIX+'/docs',swaggerUi.serve,swaggerUi.setup(openApi));
 app.get(env.API_PREFIX+'/openapi.json',(req,res)=>res.json(openApi));
}
app.use(env.API_PREFIX+'/health',healthRoutes);
app.use(env.API_PREFIX+'/auth',authRoutes);
app.use(env.API_PREFIX+'/management',managementRoutes);
app.use(env.API_PREFIX+'/tasks',taskRoutes);
app.use(env.API_PREFIX+'/sales',salesRoutes);
app.use(env.API_PREFIX+'/erp',erpRoutes);
app.use(env.API_PREFIX+'/hr',hrRoutes);
app.use(notFoundHandler);
app.use(errorHandler);
module.exports={app};
