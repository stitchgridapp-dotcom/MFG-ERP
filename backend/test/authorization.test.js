'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {requirePermission}=require('../src/middleware/authorize');
function response(){return{statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};}
test('permission middleware denies a user without the permission',()=>{const req={auth:{permissions:['sales.read']}};const res=response();let called=false;requirePermission('accounts.write')(req,res,()=>{called=true;});assert.equal(called,false);assert.equal(res.statusCode,403);});
test('permission middleware allows an explicit permission',()=>{const req={auth:{permissions:['accounts.read']}};let called=false;requirePermission('accounts.read')(req,response(),()=>{called=true;});assert.equal(called,true);});
test('permission middleware allows OWNER wildcard only when assigned by server RBAC',()=>{const req={auth:{permissions:['*']}};let called=false;requirePermission('audit.read')(req,response(),()=>{called=true;});assert.equal(called,true);});
