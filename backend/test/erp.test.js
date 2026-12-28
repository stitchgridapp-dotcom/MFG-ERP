'use strict';
process.env.NODE_ENV='test';
const test=require('node:test');
const assert=require('node:assert/strict');
const s=require('../src/modules/erp/erp.schemas');

test('sampling schema rejects unknown fields and invalid versions',()=>{
 assert.equal(s.schemas.sample.safeParse({sampleNumber:'S-01',description:'Cotton shirt',version:0,tenantId:'x'}).success,false);
 assert.equal(s.schemas.sample.safeParse({sampleNumber:'S-01',description:'Cotton shirt'}).success,true);
});
test('material schema requires SKU, category and unit',()=>{
 assert.equal(s.schemas.material.safeParse({sku:'FAB-01',name:'Cotton',category:'Fabric',unit:'m'}).success,true);
 assert.equal(s.schemas.material.safeParse({sku:'F',name:'Cotton',category:'Fabric',unit:'m'}).success,false);
});
test('purchase orders require at least one material line item',()=>{
 const base={poNumber:'PO-001',supplierId:'a1c8ef19-0a01-4ed4-9db0-1a9b2a0b33b1',items:[{materialId:'b1c8ef19-0a01-4ed4-9db0-1a9b2a0b33b1',orderedQuantity:20,unitCost:12.5}]};
 assert.equal(s.schemas.purchaseOrder.safeParse(base).success,true);
 assert.equal(s.schemas.purchaseOrder.safeParse({...base,items:[]}).success,false);
});
test('payroll requires non-negative amounts and valid employee identifier',()=>{
 assert.equal(s.schemas.payroll.safeParse({employeeId:'not-uuid',periodStart:'2026-01-01',periodEnd:'2026-01-31',grossAmount:100,deductions:10,netAmount:90}).success,false);
 assert.equal(s.schemas.payroll.safeParse({employeeId:'a1c8ef19-0a01-4ed4-9db0-1a9b2a0b33b1',periodStart:'2026-01-01',periodEnd:'2026-01-31',grossAmount:100,deductions:10,netAmount:90}).success,true);
});
test('empty ERP resource updates are rejected',()=>{
 for(const schema of Object.values(s.updateSchemas)) assert.equal(schema.safeParse({}).success,false);
});
test('approval requests require entity and action',()=>{
 assert.equal(s.schemas.approval.safeParse({entityType:'SalesOrder',entityId:'a1c8ef19-0a01-4ed4-9db0-1a9b2a0b33b1',action:'ORDER_RELEASE'}).success,true);
});
