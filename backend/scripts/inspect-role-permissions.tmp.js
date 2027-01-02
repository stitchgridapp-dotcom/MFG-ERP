const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
  const rows = await prisma.role.findMany({ include: { permissions: { include: { permission: true } }, userRoles: { select: { user: { select: { email: true } } } } } });
  for (const role of rows) console.log(JSON.stringify({ role: role.name, users: role.userRoles.map(x => x.user.email), permissions: role.permissions.map(x => x.permission.code) }));
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
