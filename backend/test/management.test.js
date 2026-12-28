'use strict';
process.env.NODE_ENV='test';
process.env.DATABASE_URL='postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET='test-access-secret-with-at-least-32-characters';
process.env.JWT_REFRESH_SECRET='test-refresh-secret-with-at-least-32-characters';
const test=require('node:test');
const assert=require('node:assert/strict');
const s=require('../src/modules/management/management.schemas');

test('user create normalizes email and accepts optional roles',()=>{
 const parsed=s.userCreate.parse({email:' USER@EXAMPLE.COM ',fullName:'Test User',initialPassword:'StrongPassword123!'});
 assert.equal(parsed.email,'user@example.com');
 assert.deepEqual(parsed.roleIds,[]);
});
test('user create rejects tenant supplied by client',()=>{
 assert.equal(s.userCreate.safeParse({email:'u@example.com',fullName:'User',initialPassword:'StrongPassword123!',tenantId:'attacker'}).success,false);
});
test('role assignment accepts only UUID role ids',()=>{
 assert.equal(s.roleAssignment.safeParse({roleIds:['not-a-uuid']}).success,false);
});
test('department code must be normalized uppercase code',()=>{
 assert.equal(s.departmentCreate.safeParse({code:'sales-team',name:'Sales Team'}).success,false);
 assert.equal(s.departmentCreate.safeParse({code:'SALES_TEAM',name:'Sales Team'}).success,true);
});
test('empty updates are rejected',()=>{
 assert.equal(s.userUpdate.safeParse({}).success,false);
 assert.equal(s.roleUpdate.safeParse({}).success,false);
 assert.equal(s.departmentUpdate.safeParse({}).success,false);
});
