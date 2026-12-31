'use strict';

const { prisma } = require('../../config/prisma');

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const clean = (v) =>
  JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)));

function isTeamWideSales(auth) {
  const roles = auth?.roles || [];
  const perms = auth?.permissions || [];
  return (
    perms.includes('*') ||
    roles.includes('OWNER') ||
    roles.includes('ADMIN') ||
    roles.includes('SALES_MANAGER') ||
    roles.includes('SALES_COORDINATOR')
  );
}

function buildSalesScopes(auth) {
  const teamWide = isTeamWideSales(auth);
  if (teamWide) {
    return {
      clientWhere: { isActive: true },
      projectWhere: {},
      orderWhere: {},
      followUpWhere: {}
    };
  }
  return {
    clientWhere: { isActive: true, assignedToId: auth.userId },
    projectWhere: {
      OR: [{ assignedToId: auth.userId }, { createdById: auth.userId }, { client: { assignedToId: auth.userId } }]
    },
    orderWhere: {
      OR: [{ createdById: auth.userId }, { client: { assignedToId: auth.userId } }, { project: { assignedToId: auth.userId } }]
    },
    followUpWhere: {
      OR: [{ assignedToId: auth.userId }, { client: { assignedToId: auth.userId } }]
    }
  };
}

function parseDateBounds(dateStr) {
  const base = dateStr ? new Date(`${String(dateStr).slice(0, 10)}T00:00:00.000Z`) : new Date();
  const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 0, 0, 0));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

async function getClientStats(auth) {
  const { clientWhere } = buildSalesScopes(auth);
  const [activeClients, totalClients] = await Promise.all([
    prisma.client.count({ where: clientWhere }),
    prisma.client.count({ where: isTeamWideSales(auth) ? {} : { assignedToId: auth.userId } })
  ]);
  return { activeClients, totalClients };
}

async function getProjectStats(auth) {
  const { projectWhere } = buildSalesScopes(auth);
  const [totalProjects, activeProjects] = await Promise.all([
    prisma.salesProject.count({ where: projectWhere }),
    prisma.salesProject.count({ where: { ...projectWhere, status: 'ACTIVE' } })
  ]);
  return { totalProjects, activeProjects };
}

async function getOrderStats(auth) {
  const { orderWhere } = buildSalesScopes(auth);
  const nonCancelledWhere = { ...orderWhere, status: { not: 'CANCELLED' } };
  const confirmedWhere = { ...orderWhere, status: { in: ['ACTIVE', 'COMPLETED'] } };

  const [totalOrders, confirmedOrders, valueAgg] = await Promise.all([
    prisma.salesOrder.count({ where: nonCancelledWhere }),
    prisma.salesOrder.count({ where: confirmedWhere }),
    prisma.salesOrder.aggregate({
      where: confirmedWhere,
      _sum: { amount: true }
    })
  ]);

  return {
    totalOrders,
    confirmedOrders,
    orderValue: Number(valueAgg._sum.amount || 0)
  };
}

async function listDashboardFollowUps(auth, query = {}) {
  const { followUpWhere } = buildSalesScopes(auth);
  const rawPage = Number(query.page);
  const rawSize = Number(query.pageSize);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isSafeInteger(rawSize) && rawSize > 0 ? Math.min(rawSize, 50) : 10;

  const where = {
    ...followUpWhere,
    status: 'PENDING'
  };

  if (query.date) {
    const { start, end } = parseDateBounds(query.date);
    where.scheduledAt = { gte: start, lt: end };
  } else {
    const { start } = parseDateBounds();
    where.scheduledAt = { gte: start };
  }

  const [items, total] = await prisma.$transaction([
    prisma.salesFollowUp.findMany({
      where,
      include: {
        client: { select: { id: true, name: true, phone: true } },
        enquiry: { select: { id: true, subject: true } }
      },
      orderBy: { scheduledAt: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.salesFollowUp.count({ where })
  ]);

  return clean({
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    }
  });
}

async function getSalesDashboardSummary(auth, query = {}) {
  const [clients, projects, orders, followUps] = await Promise.all([
    getClientStats(auth),
    getProjectStats(auth),
    getOrderStats(auth),
    listDashboardFollowUps(auth, { date: query.date, page: 1, pageSize: 5 })
  ]);

  return clean({
    clientsCount: clients.activeClients,
    totalClientsCount: clients.totalClients,
    projectsCount: projects.totalProjects,
    activeProjectsCount: projects.activeProjects,
    ordersCount: orders.totalOrders,
    confirmedOrdersCount: orders.confirmedOrders,
    orderValue: orders.orderValue,
    followUps: followUps.items,
    followUpsTotal: followUps.pagination.total
  });
}

async function listClients(auth) {
  const where = isTeamWideSales(auth) ? {} : { assignedToId: auth.userId };
  const clients = await prisma.client.findMany({
    where,
    include: {
      _count: { select: { salesOrders: true, followUps: true, projects: true } },
      projects: {
        select: {
          id: true,
          projectCode: true,
          name: true,
          grandTotal: true,
          paymentReceived: true,
          paymentPending: true,
          status: true
        },
        orderBy: { createdAt: 'desc' }
      },
      followUps: {
        take: 1,
        orderBy: { scheduledAt: 'desc' },
        select: { id: true, status: true, scheduledAt: true, purpose: true }
      },
      salesOrders: {
        where: { status: { not: 'CANCELLED' } },
        select: { id: true, amount: true, status: true, createdAt: true }
      }
    },
    orderBy: { createdAt: 'desc' },
    take: 500
  });
  return clean(clients);
}

async function getNextProjectCode() {
  const year = new Date().getFullYear();
  const prefix = `PRJ-${year}-`;
  const latest = await prisma.salesProject.findFirst({
    where: { projectCode: { startsWith: prefix } },
    orderBy: { projectCode: 'desc' },
    select: { projectCode: true }
  });
  let nextNum = 1;
  if (latest?.projectCode) {
    const tail = Number.parseInt(latest.projectCode.slice(prefix.length), 10);
    if (Number.isFinite(tail) && tail >= 1) nextNum = tail + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

async function createClient(actorUserId, input, req) {
  const {
    projects = [],
    payments = [],
    gstPercent: _clientGstPercent,
    paymentReceived: clientPaymentReceived,
    paymentMode: clientPaymentMode,
    deliveryDate: _clientDeliveryDate,
    deliveryReceiptPath: _clientDeliveryReceiptPath,
    deliveryReceiptName: _clientDeliveryReceiptName,
    ...clientData
  } = input;
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        ...clientData,
        billingAddress: clientData.billingAddress ?? clientData.shippingAddress ?? null,
        assignedToId: actorUserId
      }
    });

    const createdProjects = [];
    const createdPayments = [];
    for (let i = 0; i < projects.length; i += 1) {
      const p = projects[i];
      const suffix = `${Date.now().toString(36).toUpperCase()}-${i + 1}`;
      const projectCode = (p.projectCode && p.projectCode.trim()) || `PRJ-${new Date().getFullYear()}-${String(i + 1).padStart(4, '0')}`;
      const existingCode = await tx.salesProject.findUnique({ where: { projectCode }, select: { id: true } });
      const finalProjectCode = existingCode ? `${projectCode}-${suffix.slice(-4)}` : projectCode;

      const totalQty = p.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
      const subtotal = p.products.reduce((s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
      const gstPercent = Number(p.gstPercent ?? 18);
      const gstAmount = Math.round(((subtotal * gstPercent) / 100) * 100) / 100;
      const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
      const paymentReceived = Math.max(0, Number(p.paymentReceived ?? 0));
      const paymentPending = Math.max(0, Math.round((grandTotal - paymentReceived) * 100) / 100);

      const project = await tx.salesProject.create({
        data: {
          projectCode: finalProjectCode,
          name: p.name,
          category: p.category || null,
          productType: p.productType || null,
          gstPercent,
          subtotal,
          gstAmount,
          grandTotal,
          paymentReceived,
          paymentPending,
          paymentMode: p.paymentMode || null,
          deliveryDate: p.deliveryDate || null,
          deliveryAddress: p.deliveryAddress || client.shippingAddress || null,
          receiptPath: p.receiptPath || null,
          receiptName: p.receiptName || null,
          clientId: client.id,
          status: p.status || 'ACTIVE',
          assignedToId: actorUserId,
          createdById: actorUserId
        }
      });

      const orderNumber = `ORD-${suffix}`;
      await tx.salesOrder.create({
        data: {
          orderNumber,
          clientId: client.id,
          projectId: project.id,
          title: p.name,
          quantity: Math.max(1, totalQty),
          amount: grandTotal,
          currency: 'INR',
          status: p.status === 'DRAFT' ? 'DRAFT' : p.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
          deliveryAddress: p.deliveryAddress || client.shippingAddress || null,
          expectedDelivery: p.deliveryDate || null,
          createdById: actorUserId,
          items: {
            create: p.products.map((prod) => ({
              description: prod.name || p.name,
              sku: null,
              quantity: prod.quantity,
              unit: 'pcs',
              unitPrice: prod.unitPrice,
              lineTotal: Number(prod.quantity) * Number(prod.unitPrice),
              specifications: {
                fabric: prod.fabric || null,
                gsm: prod.gsm || null,
                color: prod.color || null,
                sizes: prod.sizes || [],
                remarks: prod.remarks || null,
                images: prod.images || []
              }
            }))
          }
        }
      });

      if (paymentReceived > 0) {
        const payRec = await tx.payment.create({
          data: {
            direction: 'INBOUND',
            partyType: 'CLIENT',
            partyId: client.id,
            amount: paymentReceived,
            currency: 'INR',
            method: p.paymentMode || 'Bank Transfer',
            paidAt: new Date(),
            status: 'COMPLETED',
            notes: `Initial payment for ${project.name} (${finalProjectCode})`,
            createdById: actorUserId
          }
        });
        createdPayments.push(payRec);
      }

      createdProjects.push(project);
    }

    for (const pay of payments) {
      const payment = await tx.payment.create({
        data: {
          direction: 'INBOUND',
          partyType: 'CLIENT',
          partyId: client.id,
          amount: pay.amount,
          currency: 'INR',
          method: pay.method || 'Bank Transfer',
          referenceNumber: pay.referenceNumber || null,
          paidAt: pay.paidAt || new Date(),
          status: 'COMPLETED',
          notes: pay.notes || null,
          createdById: actorUserId
        }
      });
      createdPayments.push(payment);
    }

    if (Number(clientPaymentReceived || 0) > 0 && createdPayments.length === 0) {
      const payment = await tx.payment.create({
        data: {
          direction: 'INBOUND',
          partyType: 'CLIENT',
          partyId: client.id,
          amount: Number(clientPaymentReceived),
          currency: 'INR',
          method: clientPaymentMode || 'Bank Transfer',
          paidAt: new Date(),
          status: 'COMPLETED',
          notes: `Initial payment for ${client.name}`,
          createdById: actorUserId
        }
      });
      createdPayments.push(payment);
    }

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'CREATE',
        entityType: 'Client',
        entityId: client.id,
        after: {
          name: client.name,
          projectsCount: createdProjects.length,
          paymentsCount: createdPayments.length
        },
        ipAddress: req.ip
      }
    });
    return clean({ ...client, createdProjects, createdPayments });
  });
}

async function updateClient(actorUserId, id, input, req, auth) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.client.findUnique({ where: { id } });
    if (!before) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && before.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to update this client.', 403);
    }
    const after = await tx.client.update({ where: { id }, data: input });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'Client',
        entityId: id,
        before: { name: before.name, email: before.email, phone: before.phone, isActive: before.isActive },
        after: { name: after.name, email: after.email, phone: after.phone, isActive: after.isActive },
        ipAddress: req.ip
      }
    });
    return clean(after);
  });
}

async function getClientById(auth, id) {
  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      projects: {
        include: { orders: { include: { items: true } } },
        orderBy: { createdAt: 'desc' }
      },
      followUps: { orderBy: { scheduledAt: 'desc' }, take: 20 }
    }
  });
  if (!client) throw fail('Client not found.', 404);
  if (!isTeamWideSales(auth) && client.assignedToId !== auth.userId) {
    throw fail('Insufficient permission to view this client.', 403);
  }
  const payments = await prisma.payment.findMany({
    where: { partyType: 'CLIENT', partyId: id },
    orderBy: { createdAt: 'desc' },
    take: 100
  });
  const totalValue = client.projects.reduce((sum, p) => {
    const val = p.grandTotal !== null && p.grandTotal !== undefined
      ? Number(p.grandTotal)
      : p.orders.reduce((os, o) => os + Number(o.amount || 0), 0);
    return sum + val;
  }, 0);
  const totalPaid = payments.reduce((sum, pay) => sum + Number(pay.amount || 0), 0);
  const pendingAmount = Math.max(0, Math.round((totalValue - totalPaid) * 100) / 100);
  return clean({
    ...client,
    payments,
    paymentSummary: { totalValue, totalPaid, pendingAmount }
  });
}

async function createProjectForClient(actorUserId, clientId, input, req, auth) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.findUnique({ where: { id: clientId } });
    if (!client) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && client.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to add project to this client.', 403);
    }
    const suffix = Date.now().toString(36).toUpperCase();
    const baseCode = (input.projectCode && input.projectCode.trim()) || await getNextProjectCode();
    const existingCode = await tx.salesProject.findUnique({ where: { projectCode: baseCode }, select: { id: true } });
    const finalProjectCode = existingCode ? `${baseCode}-${suffix.slice(-4)}` : baseCode;

    const totalQty = input.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
    const subtotal = input.products.reduce((s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
    const gstPercent = Number(input.gstPercent ?? 18);
    const gstAmount = Math.round(((subtotal * gstPercent) / 100) * 100) / 100;
    const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
    const paymentReceived = Math.max(0, Number(input.paymentReceived ?? 0));
    const paymentPending = Math.max(0, Math.round((grandTotal - paymentReceived) * 100) / 100);

    const project = await tx.salesProject.create({
      data: {
        projectCode: finalProjectCode,
        name: input.name,
        category: input.category || null,
        productType: input.productType || null,
        gstPercent,
        subtotal,
        gstAmount,
        grandTotal,
        paymentReceived,
        paymentPending,
        paymentMode: input.paymentMode || null,
        deliveryDate: input.deliveryDate || null,
        deliveryAddress: input.deliveryAddress || client.shippingAddress || null,
        receiptPath: input.receiptPath || null,
        receiptName: input.receiptName || null,
        clientId: client.id,
        status: input.status || 'ACTIVE',
        assignedToId: actorUserId,
        createdById: actorUserId
      }
    });

    await tx.salesOrder.create({
      data: {
        orderNumber: `ORD-${suffix}`,
        clientId: client.id,
        projectId: project.id,
        title: input.name,
        quantity: Math.max(1, totalQty),
        amount: grandTotal,
        currency: 'INR',
        status: input.status === 'DRAFT' ? 'DRAFT' : input.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
        deliveryAddress: input.deliveryAddress || client.shippingAddress || null,
        expectedDelivery: input.deliveryDate || null,
        createdById: actorUserId,
        items: {
          create: input.products.map((prod) => ({
            description: prod.name || input.name,
            sku: null,
            quantity: prod.quantity,
            unit: 'pcs',
            unitPrice: prod.unitPrice,
            lineTotal: Number(prod.quantity) * Number(prod.unitPrice),
            specifications: {
              fabric: prod.fabric || null,
              gsm: prod.gsm || null,
              color: prod.color || null,
              sizes: prod.sizes || [],
              remarks: prod.remarks || null,
              images: prod.images || []
            }
          }))
        }
      }
    });

    if (paymentReceived > 0) {
      await tx.payment.create({
        data: {
          direction: 'INBOUND',
          partyType: 'CLIENT',
          partyId: client.id,
          amount: paymentReceived,
          currency: 'INR',
          method: input.paymentMode || 'Bank Transfer',
          paidAt: new Date(),
          status: 'COMPLETED',
          notes: `Initial payment for ${project.name} (${finalProjectCode})`,
          createdById: actorUserId
        }
      });
    }

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'CREATE',
        entityType: 'SalesProject',
        entityId: project.id,
        after: { projectCode: finalProjectCode, name: project.name, clientId: client.id, grandTotal },
        ipAddress: req.ip
      }
    });

    return clean(project);
  });
}

async function updateProject(actorUserId, projectId, input, req, auth) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.salesProject.findUnique({
      where: { id: projectId },
      include: { client: { select: { id: true, assignedToId: true, shippingAddress: true } }, orders: true }
    });
    if (!before) throw fail('Project not found.', 404);
    if (
      auth &&
      !isTeamWideSales(auth) &&
      before.assignedToId !== actorUserId &&
      before.client?.assignedToId !== actorUserId
    ) {
      throw fail('Insufficient permission to update this project.', 403);
    }

    const totalQty = input.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
    const subtotal = input.products.reduce((s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
    const gstPercent = Number(input.gstPercent ?? before.gstPercent ?? 18);
    const gstAmount = Math.round(((subtotal * gstPercent) / 100) * 100) / 100;
    const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
    const paymentReceived = Math.max(0, Number(input.paymentReceived ?? before.paymentReceived ?? 0));
    const paymentPending = Math.max(0, Math.round((grandTotal - paymentReceived) * 100) / 100);

    const updated = await tx.salesProject.update({
      where: { id: projectId },
      data: {
        name: input.name,
        category: input.category ?? before.category,
        productType: input.productType ?? before.productType,
        gstPercent,
        subtotal,
        gstAmount,
        grandTotal,
        paymentReceived,
        paymentPending,
        paymentMode: input.paymentMode ?? before.paymentMode,
        deliveryDate: input.deliveryDate !== undefined ? input.deliveryDate : before.deliveryDate,
        deliveryAddress: input.deliveryAddress ?? before.deliveryAddress,
        receiptPath: input.receiptPath ?? before.receiptPath,
        receiptName: input.receiptName ?? before.receiptName,
        status: input.status || before.status
      }
    });

    const itemPayload = input.products.map((prod) => ({
      description: prod.name || input.name,
      sku: null,
      quantity: prod.quantity,
      unit: 'pcs',
      unitPrice: prod.unitPrice,
      lineTotal: Number(prod.quantity) * Number(prod.unitPrice),
      specifications: {
        fabric: prod.fabric || null,
        gsm: prod.gsm || null,
        color: prod.color || null,
        sizes: prod.sizes || [],
        remarks: prod.remarks || null,
        images: prod.images || []
      }
    }));

    const primaryOrder = before.orders[0];
    if (primaryOrder) {
      await tx.salesOrderItem.deleteMany({ where: { orderId: primaryOrder.id } });
      await tx.salesOrder.update({
        where: { id: primaryOrder.id },
        data: {
          title: input.name,
          quantity: Math.max(1, totalQty),
          amount: grandTotal,
          status: input.status === 'DRAFT' ? 'DRAFT' : input.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
          deliveryAddress: updated.deliveryAddress,
          expectedDelivery: updated.deliveryDate,
          items: { create: itemPayload }
        }
      });
    } else {
      await tx.salesOrder.create({
        data: {
          orderNumber: `ORD-${Date.now().toString(36).toUpperCase()}`,
          clientId: before.clientId,
          projectId: updated.id,
          title: input.name,
          quantity: Math.max(1, totalQty),
          amount: grandTotal,
          currency: 'INR',
          status: input.status === 'DRAFT' ? 'DRAFT' : input.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
          deliveryAddress: updated.deliveryAddress,
          expectedDelivery: updated.deliveryDate,
          createdById: actorUserId,
          items: { create: itemPayload }
        }
      });
    }

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'SalesProject',
        entityId: projectId,
        before: { name: before.name, grandTotal: before.grandTotal },
        after: { name: updated.name, grandTotal: updated.grandTotal },
        ipAddress: req.ip
      }
    });

    return clean(updated);
  });
}

async function recordClientPayment(actorUserId, clientId, input, req, auth) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.findUnique({ where: { id: clientId } });
    if (!client) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && client.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to record payment for this client.', 403);
    }
    const payment = await tx.payment.create({
      data: {
        direction: 'INBOUND',
        partyType: 'CLIENT',
        partyId: clientId,
        amount: input.amount,
        currency: 'INR',
        method: input.method || 'Bank Transfer',
        referenceNumber: input.referenceNumber || null,
        paidAt: input.paidAt || new Date(),
        status: 'COMPLETED',
        notes: input.notes || null,
        createdById: actorUserId
      }
    });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'CREATE',
        entityType: 'Payment',
        entityId: payment.id,
        after: { partyId: clientId, amount: input.amount, method: payment.method },
        ipAddress: req.ip
      }
    });
    return clean(payment);
  });
}

async function listProjects(auth) {
  const { projectWhere } = buildSalesScopes(auth);
  const projects = await prisma.salesProject.findMany({
    where: projectWhere,
    include: {
      client: { select: { id: true, name: true, contactPerson: true, isActive: true } },
      orders: { include: { items: true } }
    },
    orderBy: { createdAt: 'desc' },
    take: 200
  });
  return clean(projects);
}

async function listFollowUps(auth) {
  const { followUpWhere } = buildSalesScopes(auth);
  const items = await prisma.salesFollowUp.findMany({
    where: followUpWhere,
    include: {
      client: { select: { id: true, name: true, contactPerson: true } },
      enquiry: { select: { id: true, subject: true } }
    },
    orderBy: { scheduledAt: 'asc' },
    take: 200
  });
  return clean(items);
}

async function updateFollowUpStatus(actorUserId, id, input, req, auth) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.salesFollowUp.findUnique({
      where: { id },
      include: { client: { select: { assignedToId: true } } }
    });
    if (!before) throw fail('Follow-up not found.', 404);
    if (
      auth &&
      !isTeamWideSales(auth) &&
      before.assignedToId !== actorUserId &&
      before.client?.assignedToId !== actorUserId
    ) {
      throw fail('Insufficient permission to update this follow-up.', 403);
    }
    const after = await tx.salesFollowUp.update({
      where: { id },
      data: { status: input.status },
      include: {
        client: { select: { id: true, name: true, contactPerson: true } },
        enquiry: { select: { id: true, subject: true } }
      }
    });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'SalesFollowUp',
        entityId: id,
        before: { status: before.status },
        after: { status: after.status },
        ipAddress: req.ip
      }
    });
    return clean(after);
  });
}

async function listOrders(auth) {
  const { orderWhere } = buildSalesScopes(auth);
  const orders = await prisma.salesOrder.findMany({
    where: orderWhere,
    include: {
      client: { select: { id: true, name: true, contactPerson: true, isActive: true } },
      project: { select: { id: true, name: true, projectCode: true } },
      items: true
    },
    orderBy: { createdAt: 'desc' },
    take: 500
  });
  return clean(orders);
}

async function listNotifications(userId) {
  const items = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 30
  });
  return clean(items);
}

async function markAllNotificationsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() }
  });
  return { updated: result.count };
}

async function createOrder(actorUserId, input, req) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.findUnique({ where: { id: input.clientId }, select: { id: true } });
    if (!client) throw fail('Client not found.', 422);
    const { items, ...data } = input;
    const order = await tx.salesOrder.create({
      data: { ...data, createdById: actorUserId, items: { create: items } },
      include: { client: true, items: true }
    });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'CREATE',
        entityType: 'SalesOrder',
        entityId: order.id,
        after: { orderNumber: order.orderNumber, clientId: order.clientId, quantity: order.quantity, status: order.status },
        ipAddress: req.ip
      }
    });
    return order;
  });
}

async function updateOrder(actorUserId, id, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.salesOrder.findUnique({ where: { id } });
    if (!before) throw fail('Order not found.', 404);
    const after = await tx.salesOrder.update({ where: { id }, data: input, include: { client: true, items: true } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'SalesOrder',
        entityId: id,
        before: { status: before.status, quantity: before.quantity },
        after: { status: after.status, quantity: after.quantity },
        ipAddress: req.ip
      }
    });
    return after;
  });
}

module.exports = {
  getSalesDashboardSummary,
  getClientStats,
  getProjectStats,
  getOrderStats,
  listDashboardFollowUps,
  listClients,
  getClientById,
  getNextProjectCode,
  createClient,
  updateClient,
  createProjectForClient,
  updateProject,
  recordClientPayment,
  listProjects,
  listFollowUps,
  updateFollowUpStatus,
  listOrders,
  createOrder,
  updateOrder,
  listNotifications,
  markAllNotificationsRead
};
