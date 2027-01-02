const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
 const rows = await prisma.employee.findMany({ where: { department: { code: 'HR' } }, select: { employeeCode: true, fullName: true, email: true, userId: true } });
 console.log(JSON.stringify(rows));
 const users = await prisma.user.findMany({ where: { userRoles: { some: { role: { name: 'HR' } } } }, select: { email: true, status: true, userRoles: { select: { role: { select: { name: true } } } } } });
 console.log(JSON.stringify(users));
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
