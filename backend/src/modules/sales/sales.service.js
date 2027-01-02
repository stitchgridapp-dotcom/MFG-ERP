'use strict';

const bcrypt = require('bcrypt');
const { prisma } = require('../../config/prisma');
const { env } = require('../../config/env');
const { supabaseAdmin } = require('../../config/supabase');
const storage = require('../../services/storage.service');
const { emitToModule, emitToUser } = require('../realtime/socket');

function emitSalesChange(actorUserId, entity, action, extra = {}) {
  const payload = { entity, action, actorUserId, ...extra };
  emitToModule('sales', 'sales:data:changed', payload);
  emitToModule('hr', 'sales:data:changed', payload);
}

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
  const created = await prisma.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        ...clientData,
        billingAddress: clientData.billingAddress ?? clientData.shippingAddress ?? null,
        workflowStatus: 'PENDING',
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
          createdById: actorUserId,
          stages: {
            create: DEFAULT_PROJECT_STAGES.map((st) => ({
              stageKey: st.stageKey,
              stageLabel: st.stageLabel,
              sortOrder: st.sortOrder,
              status: 'PENDING',
              progressPercent: 0
            }))
          }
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
    const created = clean({ ...client, createdProjects, createdPayments });
    return created;
  });
  emitSalesChange(actorUserId, 'Client', 'CREATED', { clientId: created.id });
  return created;
}

async function updateClient(actorUserId, id, input, req, auth) {
  const {
    projects,
    payments,
    gstPercent: _clientGstPercent,
    paymentReceived: _clientPaymentReceived,
    paymentMode: _clientPaymentMode,
    deliveryDate: _clientDeliveryDate,
    deliveryReceiptPath: _clientDeliveryReceiptPath,
    deliveryReceiptName: _clientDeliveryReceiptName,
    ...clientData
  } = input;

  const created = await prisma.$transaction(async (tx) => {
    const before = await tx.client.findUnique({ where: { id } });
    if (!before) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && before.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to update this client.', 403);
    }

    const clientPatch = { ...clientData };
    if (clientPatch.shippingAddress !== undefined && clientPatch.billingAddress === undefined) {
      clientPatch.billingAddress = clientPatch.shippingAddress;
    }
    const after = Object.keys(clientPatch).length > 0
      ? await tx.client.update({ where: { id }, data: clientPatch })
      : before;

    if (Array.isArray(projects)) {
      const existingProjects = await tx.salesProject.findMany({
        where: { clientId: id },
        include: { orders: { orderBy: { createdAt: 'asc' }, take: 1 } }
      });
      const existingById = new Map(existingProjects.map((ep) => [ep.id, ep]));

      for (let i = 0; i < projects.length; i += 1) {
        const p = projects[i];
        const totalQty = p.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
        const subtotal = p.products.reduce((s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
        const gstPercent = Number(p.gstPercent ?? 18);
        const gstAmount = Math.round(((subtotal * gstPercent) / 100) * 100) / 100;
        const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
        const paymentReceived = Math.max(0, Number(p.paymentReceived ?? 0));
        const paymentPending = Math.max(0, Math.round((grandTotal - paymentReceived) * 100) / 100);

        const mappedItems = p.products.map((prod, idx) => {
          const qty = Number(prod.quantity || 1);
          const unitPrice = Number(prod.unitPrice || 0);
          return {
            description: prod.name || p.name || `Product ${idx + 1}`,
            sku: p.projectCode ? `${p.projectCode}-P${idx + 1}` : null,
            quantity: qty,
            unit: 'pcs',
            unitPrice,
            lineTotal: Math.round(qty * unitPrice * 100) / 100,
            specifications: {
              fabric: prod.fabric || null,
              gsm: prod.gsm || null,
              color: prod.color || null,
              sizes: prod.sizes || [],
              remarks: prod.remarks || null,
              images: (prod.images || []).map((img) => ({
                storagePath: img.storagePath,
                fileName: img.fileName,
                mimeType: img.mimeType || 'image/jpeg'
              }))
            }
          };
        });

        if (p.id && existingById.has(p.id)) {
          const existingProj = existingById.get(p.id);
          await tx.salesProject.update({
            where: { id: existingProj.id },
            data: {
              name: p.name,
              category: p.category || null,
              gstPercent,
              subtotal,
              gstAmount,
              grandTotal,
              paymentReceived,
              paymentPending,
              paymentMode: p.paymentMode || null,
              deliveryDate: p.deliveryDate || null,
              deliveryAddress: p.deliveryAddress || after.shippingAddress || null,
              receiptPath: p.receiptPath || null,
              receiptName: p.receiptName || null,
              status: p.status || existingProj.status || 'ACTIVE'
            }
          });

          const primaryOrder = existingProj.orders?.[0];
          if (primaryOrder) {
            await tx.salesOrder.update({
              where: { id: primaryOrder.id },
              data: {
                title: p.name,
                quantity: Math.max(1, totalQty),
                amount: grandTotal,
                deliveryAddress: p.deliveryAddress || after.shippingAddress || null,
                expectedDelivery: p.deliveryDate || null
              }
            });
            await tx.salesOrderItem.deleteMany({ where: { orderId: primaryOrder.id } });
            await tx.salesOrderItem.createMany({
              data: mappedItems.map((it) => ({ ...it, orderId: primaryOrder.id }))
            });
          } else {
            const ordSuffix = `${Date.now().toString(36).toUpperCase()}-${i + 1}`;
            await tx.salesOrder.create({
              data: {
                orderNumber: `ORD-${ordSuffix}`,
                clientId: id,
                projectId: existingProj.id,
                title: p.name,
                quantity: Math.max(1, totalQty),
                amount: grandTotal,
                currency: 'INR',
                status: 'ACTIVE',
                deliveryAddress: p.deliveryAddress || after.shippingAddress || null,
                expectedDelivery: p.deliveryDate || null,
                createdById: actorUserId,
                items: { create: mappedItems }
              }
            });
          }
        } else {
          const suffix = `${Date.now().toString(36).toUpperCase()}-${i + 1}`;
          const baseCode = (p.projectCode && p.projectCode.trim()) || `PRJ-${new Date().getFullYear()}-${String(existingProjects.length + i + 1).padStart(4, '0')}`;
          const dupCode = await tx.salesProject.findUnique({ where: { projectCode: baseCode }, select: { id: true } });
          const finalProjectCode = dupCode ? `${baseCode}-${suffix.slice(-4)}` : baseCode;

          const createdProj = await tx.salesProject.create({
            data: {
              projectCode: finalProjectCode,
              clientId: id,
              name: p.name,
              category: p.category || null,
              gstPercent,
              subtotal,
              gstAmount,
              grandTotal,
              paymentReceived,
              paymentPending,
              paymentMode: p.paymentMode || null,
              deliveryDate: p.deliveryDate || null,
              deliveryAddress: p.deliveryAddress || after.shippingAddress || null,
              receiptPath: p.receiptPath || null,
              receiptName: p.receiptName || null,
              status: p.status || 'ACTIVE',
              stages: {
                create: DEFAULT_PROJECT_STAGES.map((st) => ({
                  stageKey: st.stageKey,
                  stageLabel: st.stageLabel,
                  sortOrder: st.sortOrder,
                  status: 'PENDING',
                  progressPercent: 0
                }))
              }
            }
          });

          await tx.salesOrder.create({
            data: {
              orderNumber: `ORD-${suffix}`,
              clientId: id,
              projectId: createdProj.id,
              title: p.name,
              quantity: Math.max(1, totalQty),
              amount: grandTotal,
              currency: 'INR',
              status: 'ACTIVE',
              deliveryAddress: p.deliveryAddress || after.shippingAddress || null,
              expectedDelivery: p.deliveryDate || null,
              createdById: actorUserId,
              items: { create: mappedItems }
            }
          });
        }
      }
    }

    if (Array.isArray(payments)) {
      for (const pay of payments) {
        if (!pay.id && Number(pay.amount || 0) > 0) {
          await tx.payment.create({
            data: {
              direction: 'INCOMING',
              partyType: 'CLIENT',
              partyId: id,
              amount: Number(pay.amount),
              method: pay.method || _clientPaymentMode || 'Bank Transfer',
              referenceNumber: pay.referenceNumber || null,
              paidAt: pay.paidAt || new Date(),
              notes: pay.notes || null,
              createdById: actorUserId
            }
          });
        }
      }
    }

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
  emitSalesChange(actorUserId, 'SalesFollowUp', 'UPDATED', { followUpId: id });
  return created;
}

async function deleteClient(actorUserId, id, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
    const before = await tx.client.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            projects: true,
            salesOrders: true,
            invoices: true,
            enquiries: true,
            followUps: true
          }
        }
      }
    });
    if (!before) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && before.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to delete this client.', 403);
    }

    const paymentsCount = await tx.payment.count({
      where: { partyType: 'CLIENT', partyId: id }
    });

    if (
      before._count.projects > 0 ||
      before._count.salesOrders > 0 ||
      before._count.invoices > 0 ||
      paymentsCount > 0
    ) {
      throw fail(
        'Cannot permanently delete this client because it has linked projects, orders, invoices, or payment records. Please deactivate the client instead.',
        409
      );
    }

    if (before._count.followUps > 0) {
      await tx.salesFollowUp.deleteMany({ where: { clientId: id } });
    }
    if (before._count.enquiries > 0) {
      await tx.salesEnquiry.deleteMany({ where: { clientId: id } });
    }

    await tx.client.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'DELETE',
        entityType: 'Client',
        entityId: id,
        before: { name: before.name, email: before.email, phone: before.phone },
        ipAddress: req.ip
      }
    });
    return { id, deleted: true };
  });
  emitSalesChange(actorUserId, 'Client', 'DELETED', { clientId: id });
  return created;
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

  const enrichedProjects = await Promise.all(
    client.projects.map(async (proj) => ({
      ...proj,
      orders: await Promise.all(
        (proj.orders || []).map(async (ord) => ({
          ...ord,
          items: await Promise.all(
            (ord.items || []).map(async (it) => {
              const specs = it.specifications && typeof it.specifications === 'object' ? it.specifications : {};
              const imgs = Array.isArray(specs.images) ? specs.images : [];
              const hydratedImgs = await Promise.all(
                imgs.map(async (img) => {
                  if (!img?.storagePath) return img;
                  try {
                    const signed = await storage.createSignedDownloadUrl(img.storagePath, 3600);
                    return { ...img, previewUrl: signed.signedUrl || '' };
                  } catch {
                    return img;
                  }
                })
              );
              return {
                ...it,
                specifications: { ...specs, images: hydratedImgs }
              };
            })
          )
        }))
      )
    }))
  );

  return clean({
    ...client,
    projects: enrichedProjects,
    payments,
    paymentSummary: { totalValue, totalPaid, pendingAmount }
  });
}

async function createProjectForClient(actorUserId, clientId, input, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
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
        createdById: actorUserId,
        stages: {
          create: DEFAULT_PROJECT_STAGES.map((st) => ({
            stageKey: st.stageKey,
            stageLabel: st.stageLabel,
            sortOrder: st.sortOrder,
            status: 'PENDING',
            progressPercent: 0
          }))
        }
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
  emitSalesChange(actorUserId, 'SalesProject', 'CREATED', { projectId: created.id, clientId });
  return created;
}

async function updateProject(actorUserId, projectId, input, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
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
  emitSalesChange(actorUserId, 'SalesProject', 'UPDATED', { projectId });
  return created;
}

async function recordClientPayment(actorUserId, clientId, input, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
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
  emitSalesChange(actorUserId, 'Payment', 'CREATED', { clientId });
  return created;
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
  const created = await prisma.$transaction(async (tx) => {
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
  emitSalesChange(actorUserId, 'SalesFollowUp', 'UPDATED', { followUpId: id });
  return created;
}

async function deleteClient(actorUserId, id, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
    const before = await tx.client.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            projects: true,
            salesOrders: true,
            invoices: true,
            enquiries: true,
            followUps: true
          }
        }
      }
    });
    if (!before) throw fail('Client not found.', 404);
    if (auth && !isTeamWideSales(auth) && before.assignedToId !== actorUserId) {
      throw fail('Insufficient permission to delete this client.', 403);
    }

    const paymentsCount = await tx.payment.count({
      where: { partyType: 'CLIENT', partyId: id }
    });

    if (
      before._count.projects > 0 ||
      before._count.salesOrders > 0 ||
      before._count.invoices > 0 ||
      paymentsCount > 0
    ) {
      throw fail(
        'Cannot permanently delete this client because it has linked projects, orders, invoices, or payment records. Please deactivate the client instead.',
        409
      );
    }

    if (before._count.followUps > 0) {
      await tx.salesFollowUp.deleteMany({ where: { clientId: id } });
    }
    if (before._count.enquiries > 0) {
      await tx.salesEnquiry.deleteMany({ where: { clientId: id } });
    }

    await tx.client.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'DELETE',
        entityType: 'Client',
        entityId: id,
        before: { name: before.name, email: before.email, phone: before.phone },
        ipAddress: req.ip
      }
    });
    return { id, deleted: true };
  });
  emitSalesChange(actorUserId, 'Client', 'DELETED', { clientId: id });
  return created;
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

async function resolveSalesEmployee(auth) {
  const employee = await prisma.employee.findUnique({
    where: { userId: auth.userId },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      department: { select: { id: true, code: true, name: true } }
    }
  });
  if (!employee) {
    throw fail('Your user account is not linked to an Employee profile.', 403);
  }
  return employee;
}

function parseWorkDate(dateStr) {
  return new Date(String(dateStr).slice(0, 10) + 'T00:00:00.000Z');
}

function getIndiaDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + '-' + values.month + '-' + values.day;
}

async function getMyDailyWorkLogReminders(auth) {
  const employee = await prisma.employee.findUnique({
    where: { userId: auth.userId },
    select: { id: true, joinDate: true, createdAt: true }
  });
  if (!employee) throw fail('Your user account is not linked to an Employee profile.', 403);

  const today = getIndiaDateString();
  // Employee work reports begin on their joining date. Only dates strictly
  // before today are overdue, so a new joiner never gets a reminder on day one.
  const startDate = employee.joinDate
    ? employee.joinDate.toISOString().slice(0, 10)
    : getIndiaDateString(employee.createdAt);
  const start = parseWorkDate(startDate);
  const end = parseWorkDate(today);
  if (start >= end) return { dates: [], count: 0, oldestDate: null };

  const logs = await prisma.salesDailyWorkLog.findMany({
    where: { employeeId: employee.id, workDate: { gte: start, lt: end } },
    select: { workDate: true }
  });
  const submitted = new Set(logs.map((log) => log.workDate.toISOString().slice(0, 10)));
  const dates = [];
  for (let cursor = new Date(start); cursor < end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    if (!submitted.has(date)) dates.push(date);
  }
  return { dates, count: dates.length, oldestDate: dates[0] || null };
}

function parseTaskPoints(description) {
  return String(description || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[\.\)]\s*|[-•]\s*)/, '').trim())
    .filter(Boolean);
}

function serializeTaskDescription(input) {
  if (Array.isArray(input.points) && input.points.length > 0) {
    const cleaned = input.points
      .map((p) => String(p || '').replace(/^\s*(?:\d+[\.\)]\s*|[-•]\s*)/, '').trim())
      .filter(Boolean);
    if (cleaned.length > 0) {
      return cleaned.map((p, idx) => `${idx + 1}. ${p}`).join('\n');
    }
  }
  return String(input.description || '').trim();
}

function formatWorkLog(log) {
  if (!log) return log;
  return clean({
    ...log,
    points: parseTaskPoints(log.description)
  });
}

async function createDailyWorkLog(auth, input, req) {
  const employee = await resolveSalesEmployee(auth);
  const created = await prisma.$transaction(async (tx) => {
    const workDate = parseWorkDate(input.workDate);
    const existing = await tx.salesDailyWorkLog.findFirst({ where: { employeeId: employee.id, workDate }, select: { id: true } });
    if (existing) throw fail('A daily work report already exists for this date. Please edit the existing report.', 409);
    const description = serializeTaskDescription(input);
    const log = await tx.salesDailyWorkLog.create({
      data: {
        employeeId: employee.id,
        workDate,
        description
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { id: true, code: true, name: true } }
          }
        }
      }
    });
    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'CREATE',
        entityType: 'SalesDailyWorkLog',
        entityId: log.id,
        after: { workDate: input.workDate, employeeId: employee.id },
        ipAddress: req?.ip
      }
    });
    return formatWorkLog(log);
  });
  emitToModule('hr', 'sales:daily-work-log:changed', {
    action: 'CREATED',
    logId: created.id,
    employeeName: employee.fullName,
    workDate: input.workDate
  });
  emitToUser(auth.userId, 'sales:daily-work-log:changed', { action: 'CREATED', logId: created.id });
  return created;
}

const DEFAULT_PROJECT_STAGES = [
  { stageKey: 'SAMPLING', stageLabel: 'Sampling', sortOrder: 1 },
  { stageKey: 'SOURCING', stageLabel: 'Sourcing', sortOrder: 2 },
  { stageKey: 'PRODUCTION', stageLabel: 'Production', sortOrder: 3 },
  { stageKey: 'QUALITY_CHECK', stageLabel: 'Quality Check', sortOrder: 4 },
  { stageKey: 'DISPATCH', stageLabel: 'Dispatch', sortOrder: 5 },
  { stageKey: 'DELIVERY', stageLabel: 'Delivery', sortOrder: 6 }
];

function computeProjectWorkflow(project) {
  const stages = project.stages || [];
  if (!stages.length) {
    if (project.status === 'COMPLETED') return { workflowStatus: 'Completed', progressPercent: 100 };
    return { workflowStatus: 'Pending', progressPercent: 0 };
  }
  const totalPct = stages.reduce((sum, s) => {
    if (s.status === 'COMPLETED') return sum + 100;
    if (s.status === 'IN_PROGRESS') return sum + Math.max(0, Math.min(100, Number(s.progressPercent || 0)));
    return sum;
  }, 0);
  const progressPercent = Math.round(totalPct / stages.length);
  const allCompleted = stages.every((s) => s.status === 'COMPLETED');
  const anyStarted = stages.some((s) => s.status === 'IN_PROGRESS' || s.status === 'COMPLETED');
  const workflowStatus = allCompleted ? 'Completed' : anyStarted ? 'In Progress' : 'Pending';
  return { workflowStatus, progressPercent };
}

async function listOrdersDirectory(auth) {
  const where = isTeamWideSales(auth) ? {} : { assignedToId: auth.userId };
  const clients = await prisma.client.findMany({
    where,
    include: {
      projects: {
        include: {
          stages: { orderBy: { sortOrder: 'asc' } },
          orders: {
            where: { status: { not: 'CANCELLED' } },
            select: { id: true, amount: true, quantity: true, status: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      }
    },
    orderBy: { createdAt: 'desc' },
    take: 500
  });

  let totalProjects = 0;
  let pendingProjects = 0;
  let inProgressProjects = 0;
  let completedProjects = 0;
  let grandTotalValue = 0;

  const formattedClients = clients.map((c, idx) => {
    let clientPending = 0;
    let clientInProgress = 0;
    let clientCompleted = 0;
    let clientValue = 0;

    let clientOrdersCount = 0;
    let latestActivity = c.updatedAt || c.createdAt;
    const formattedProjects = c.projects.map((p) => {
      const { workflowStatus, progressPercent } = computeProjectWorkflow(p);
      const val = p.grandTotal !== null && p.grandTotal !== undefined
        ? Number(p.grandTotal)
        : p.orders.reduce((s, o) => s + Number(o.amount || 0), 0);
      clientValue += val;
      clientOrdersCount += p.orders.length;
      if (p.updatedAt && new Date(p.updatedAt) > new Date(latestActivity)) {
        latestActivity = p.updatedAt;
      }
      totalProjects += 1;
      if (workflowStatus === 'Completed') {
        completedProjects += 1;
        clientCompleted += 1;
      } else if (workflowStatus === 'In Progress') {
        inProgressProjects += 1;
        clientInProgress += 1;
      } else {
        pendingProjects += 1;
        clientPending += 1;
      }
      return { ...p, workflowStatus, progressPercent, totalValue: val };
    });

    grandTotalValue += clientValue;

    let clientWorkflowStatus = 'Pending';
    if (formattedProjects.length > 0) {
      if (clientCompleted === formattedProjects.length) {
        clientWorkflowStatus = 'Completed';
      } else if (clientInProgress > 0 || clientCompleted > 0) {
        clientWorkflowStatus = 'In Progress';
      }
    }

    const suffix = String(c.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
    return {
      id: c.id,
      clientCode: `CL-${suffix || String(idx + 1).padStart(3, '0')}`,
      name: c.name,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      shippingAddress: c.shippingAddress,
      pinCode: c.pinCode,
      isActive: c.isActive,
      createdAt: c.createdAt,
      latestActivity,
      projectsCount: formattedProjects.length,
      ordersCount: clientOrdersCount,
      totalValue: clientValue,
      workflowStatus: clientWorkflowStatus,
      projects: formattedProjects.map((p) => ({
        id: p.id,
        projectCode: p.projectCode,
        name: p.name,
        workflowStatus: p.workflowStatus
      })),
      projectsSummary: {
        total: formattedProjects.length,
        pending: clientPending,
        inProgress: clientInProgress,
        completed: clientCompleted
      }
    };
  });

  return clean({
    stats: {
      totalClients: formattedClients.length,
      totalProjects,
      pendingProjects,
      inProgressProjects,
      completedProjects,
      totalValue: grandTotalValue
    },
    clients: formattedClients
  });
}

async function getProjectDetails(auth, projectId) {
  let project = await prisma.salesProject.findUnique({
    where: { id: projectId },
    include: {
      client: true,
      stages: { orderBy: { sortOrder: 'asc' } },
      orders: {
        include: { items: true },
        orderBy: { createdAt: 'desc' }
      }
    }
  });
  if (!project) throw fail('Project not found.', 404);
  if (
    !isTeamWideSales(auth) &&
    project.assignedToId !== auth.userId &&
    project.client?.assignedToId !== auth.userId
  ) {
    throw fail('Insufficient permission to view this project.', 403);
  }

  if (!project.stages || project.stages.length === 0) {
    await prisma.salesProjectStage.createMany({
      data: DEFAULT_PROJECT_STAGES.map((st) => ({
        projectId: project.id,
        stageKey: st.stageKey,
        stageLabel: st.stageLabel,
        sortOrder: st.sortOrder,
        status: project.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
        progressPercent: project.status === 'COMPLETED' ? 100 : 0,
        completedAt: project.status === 'COMPLETED' ? project.updatedAt : null
      })),
      skipDuplicates: true
    });
    project = await prisma.salesProject.findUnique({
      where: { id: projectId },
      include: {
        client: true,
        stages: { orderBy: { sortOrder: 'asc' } },
        orders: {
          include: { items: true },
          orderBy: { createdAt: 'desc' }
        }
      }
    });
  }

  const orderIds = project.orders.map((o) => o.id);
  const [activities, payments] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        OR: [
          { entityType: 'SalesProject', entityId: project.id },
          { entityType: 'SalesProjectStage', entityId: project.id },
          ...(orderIds.length ? [{ entityType: 'SalesOrder', entityId: { in: orderIds } }] : [])
        ]
      },
      include: { actor: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50
    }),
    prisma.payment.findMany({
      where: { partyType: 'CLIENT', partyId: project.clientId },
      orderBy: { createdAt: 'desc' },
      take: 50
    })
  ]);

  const { workflowStatus, progressPercent } = computeProjectWorkflow(project);
  return clean({
    ...project,
    workflowStatus,
    progressPercent,
    activities,
    payments
  });
}

async function updateProjectStage(actorUserId, projectId, stageKey, input, req, auth) {
  const created = await prisma.$transaction(async (tx) => {
    const project = await tx.salesProject.findUnique({
      where: { id: projectId },
      include: {
        client: { select: { id: true, assignedToId: true } },
        stages: { orderBy: { sortOrder: 'asc' } }
      }
    });
    if (!project) throw fail('Project not found.', 404);
    if (
      auth &&
      !isTeamWideSales(auth) &&
      project.assignedToId !== actorUserId &&
      project.client?.assignedToId !== actorUserId
    ) {
      throw fail('Insufficient permission to update this project stage.', 403);
    }

    if (!project.stages.length) {
      await tx.salesProjectStage.createMany({
        data: DEFAULT_PROJECT_STAGES.map((st) => ({
          projectId,
          stageKey: st.stageKey,
          stageLabel: st.stageLabel,
          sortOrder: st.sortOrder,
          status: 'PENDING',
          progressPercent: 0
        })),
        skipDuplicates: true
      });
    }

    const nextStatus = input.status;
    const nextProgress =
      nextStatus === 'COMPLETED'
        ? 100
        : nextStatus === 'PENDING'
        ? 0
        : Math.max(1, Math.min(99, Number(input.progressPercent ?? 50)));

    const stage = await tx.salesProjectStage.update({
      where: { projectId_stageKey: { projectId, stageKey } },
      data: {
        status: nextStatus,
        progressPercent: nextProgress,
        completedAt: nextStatus === 'COMPLETED' ? new Date() : null,
        notes: input.notes !== undefined ? input.notes : undefined,
        updatedById: actorUserId
      }
    });

    const allStages = await tx.salesProjectStage.findMany({
      where: { projectId },
      orderBy: { sortOrder: 'asc' }
    });
    const allCompleted = allStages.length > 0 && allStages.every((s) => s.status === 'COMPLETED');
    await tx.salesProject.update({
      where: { id: projectId },
      data: { status: allCompleted ? 'COMPLETED' : 'ACTIVE' }
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'SalesProject',
        entityId: projectId,
        after: {
          stageKey,
          stageLabel: stage.stageLabel,
          status: nextStatus,
          progressPercent: nextProgress,
          notes: input.notes || null
        },
        ipAddress: req?.ip
      }
    });

    const result = clean({ stage, stages: allStages, ...computeProjectWorkflow({ status: allCompleted ? 'COMPLETED' : 'ACTIVE', stages: allStages }) });
    return result;
  });
  emitSalesChange(actorUserId, 'SalesProjectStage', 'UPDATED', { projectId, stageKey });
  return created;
}

async function getOrderDetails(auth, orderId) {
  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: {
      client: true,
      project: { include: { stages: { orderBy: { sortOrder: 'asc' } } } },
      items: true
    }
  });
  if (!order) throw fail('Order not found.', 404);
  if (
    !isTeamWideSales(auth) &&
    order.createdById !== auth.userId &&
    order.client?.assignedToId !== auth.userId &&
    order.project?.assignedToId !== auth.userId
  ) {
    throw fail('Insufficient permission to view this order.', 403);
  }

  const [payments, timeline] = await Promise.all([
    prisma.payment.findMany({
      where: { partyType: 'CLIENT', partyId: order.clientId },
      orderBy: { createdAt: 'desc' },
      take: 50
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { entityType: 'SalesOrder', entityId: order.id },
          ...(order.projectId ? [{ entityType: 'SalesProject', entityId: order.projectId }] : [])
        ]
      },
      include: { actor: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50
    })
  ]);

  const totalPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const orderAmount = Number(order.amount || 0);
  const paidPercent = orderAmount > 0 ? Math.min(100, Math.round((totalPaid / orderAmount) * 100)) : 0;

  return clean({
    ...order,
    payments,
    paymentSummary: {
      orderAmount,
      totalPaid,
      pendingAmount: Math.max(0, orderAmount - totalPaid),
      paidPercent
    },
    timeline
  });
}

async function listMyDailyWorkLogs(auth, query = {}) {
  const employee = await resolveSalesEmployee(auth);
  const rawPage = Number(query.page);
  const rawSize = Number(query.pageSize);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isSafeInteger(rawSize) && rawSize > 0 ? Math.min(rawSize, 50) : 10;

  const where = { employeeId: employee.id };
  if (query.date) {
    where.workDate = parseWorkDate(query.date);
  } else if (query.from || query.to) {
    where.workDate = {};
    if (query.from) where.workDate.gte = parseWorkDate(query.from);
    if (query.to) where.workDate.lte = parseWorkDate(query.to);
  }
  if (query.search && String(query.search).trim()) {
    where.description = { contains: String(query.search).trim(), mode: 'insensitive' };
  }

  const sortDir = String(query.sort || '').toLowerCase() === 'oldest' ? 'asc' : 'desc';

  const [items, total] = await prisma.$transaction([
    prisma.salesDailyWorkLog.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { id: true, code: true, name: true } }
          }
        }
      },
      orderBy: [{ workDate: sortDir }, { createdAt: sortDir }],
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.salesDailyWorkLog.count({ where })
  ]);

  return clean({
    items: items.map(formatWorkLog),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    }
  });
}

async function getMyDailyWorkLogById(auth, id) {
  const employee = await resolveSalesEmployee(auth);
  const log = await prisma.salesDailyWorkLog.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          department: { select: { id: true, code: true, name: true } }
        }
      }
    }
  });
  if (!log) throw fail('Daily work log not found.', 404);
  if (log.employeeId !== employee.id) {
    throw fail('Insufficient permission to access another employee work log.', 403);
  }
  return formatWorkLog(log);
}

async function updateMyDailyWorkLog(auth, id, input, req) {
  const employee = await resolveSalesEmployee(auth);
  const created = await prisma.$transaction(async (tx) => {
    const before = await tx.salesDailyWorkLog.findUnique({ where: { id } });
    if (!before) throw fail('Daily work log not found.', 404);
    if (before.employeeId !== employee.id) {
      throw fail('Insufficient permission to update another employee work log.', 403);
    }

    const data = {};
    if (input.workDate !== undefined) {
      const nextWorkDate = parseWorkDate(input.workDate);
      const duplicate = await tx.salesDailyWorkLog.findFirst({
        where: { employeeId: employee.id, workDate: nextWorkDate, id: { not: id } },
        select: { id: true }
      });
      if (duplicate) throw fail('A daily work report already exists for this date. Please edit that report instead.', 409);
      data.workDate = nextWorkDate;
    }
    if (input.points !== undefined || input.description !== undefined) {
      data.description = serializeTaskDescription(input);
    }

    const after = await tx.salesDailyWorkLog.update({
      where: { id },
      data,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { id: true, code: true, name: true } }
          }
        }
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'UPDATE',
        entityType: 'SalesDailyWorkLog',
        entityId: id,
        before: { workDate: before.workDate, description: before.description },
        after: { workDate: after.workDate, description: after.description },
        ipAddress: req?.ip
      }
    });
    return formatWorkLog(after);
  });
  emitToModule('hr', 'sales:daily-work-log:changed', { action: 'UPDATED', logId: id });
  emitToUser(auth.userId, 'sales:daily-work-log:changed', { action: 'UPDATED', logId: id });
  return created;
}

async function deleteMyDailyWorkLog(auth, id, req) {
  const employee = await resolveSalesEmployee(auth);
  const res = await prisma.$transaction(async (tx) => {
    const before = await tx.salesDailyWorkLog.findUnique({ where: { id } });
    if (!before) throw fail('Daily work log not found.', 404);
    if (before.employeeId !== employee.id) {
      throw fail('Insufficient permission to delete another employee work log.', 403);
    }

    await tx.salesDailyWorkLog.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'DELETE',
        entityType: 'SalesDailyWorkLog',
        entityId: id,
        before: { workDate: before.workDate, description: before.description },
        ipAddress: req?.ip
      }
    });
    return { id, deleted: true };
  });
  emitToModule('hr', 'sales:daily-work-log:changed', { action: 'DELETED', logId: id });
  emitToUser(auth.userId, 'sales:daily-work-log:changed', { action: 'DELETED', logId: id });
  return res;
}

async function createOrder(actorUserId, input, req) {
  const created = await prisma.$transaction(async (tx) => {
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
  emitSalesChange(actorUserId, 'SalesOrder', 'CREATED', { orderId: created.id, clientId: created.clientId });
  return created;
}

async function updateOrder(actorUserId, id, input, req) {
  const created = await prisma.$transaction(async (tx) => {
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
  emitSalesChange(actorUserId, 'SalesOrder', 'UPDATED', { orderId: created.id, clientId: created.clientId });
  return created;
}

const DEFAULT_SALES_PREFS = {
  emailNotifications: true,
  inAppNotifications: true,
  orderAlerts: true,
  followUpAlerts: true,
  taskAlerts: true
};

async function getSalesProfile(auth) {
  const prefKey = `user_prefs:${auth.userId}`;
  const now = new Date();
  const [user, prefRow, sessions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        supabaseAuthId: true,
        lastLoginAt: true,
        userRoles: {
          include: {
            role: { select: { id: true, name: true } }
          }
        },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            phone: true,
            designation: true,
            designationRef: { select: { id: true, title: true } },
            department: { select: { id: true, code: true, name: true } },
            reportsTo: { select: { id: true, fullName: true, designation: true, designationRef: { select: { title: true } } } },
            joinDate: true,
            status: true
          }
        }
      }
    }),
    prisma.hrSetting.findUnique({ where: { key: prefKey } }),
    prisma.refreshSession.findMany({
      where: { userId: auth.userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true }
    })
  ]);

  if (!user) throw fail('Sales profile not found.', 404);

  const rawPref = prefRow?.value && typeof prefRow.value === 'object' ? prefRow.value : {};
  const avatarPath = typeof rawPref.avatarPath === 'string' && rawPref.avatarPath ? rawPref.avatarPath : null;
  let avatarUrl = null;
  if (avatarPath) {
    try {
      const signed = await storage.createSignedDownloadUrl(avatarPath, 3600);
      avatarUrl = signed.signedUrl || null;
    } catch {
      avatarUrl = null;
    }
  }

  const preferences = {
    emailNotifications: rawPref.emailNotifications ?? DEFAULT_SALES_PREFS.emailNotifications,
    inAppNotifications: rawPref.inAppNotifications ?? DEFAULT_SALES_PREFS.inAppNotifications,
    orderAlerts: rawPref.orderAlerts ?? DEFAULT_SALES_PREFS.orderAlerts,
    followUpAlerts: rawPref.followUpAlerts ?? DEFAULT_SALES_PREFS.followUpAlerts,
    taskAlerts: rawPref.taskAlerts ?? DEFAULT_SALES_PREFS.taskAlerts
  };

  const emp = user.employee;
  const designation =
    emp?.designationRef?.title ||
    emp?.designation ||
    (user.userRoles?.[0]?.role?.name ? user.userRoles[0].role.name.replace(/_/g, ' ') : 'Sales Executive');
  const reportingManager =
    emp?.reportsTo?.fullName ||
    emp?.reportsTo?.designationRef?.title ||
    emp?.reportsTo?.designation ||
    'Sales Manager';

  return clean({
    id: user.id,
    fullName: emp?.fullName || user.fullName,
    email: user.email,
    phone: emp?.phone || user.phone || '',
    employeeCode: emp?.employeeCode || '—',
    departmentName: emp?.department?.name || 'Sales',
    departmentCode: emp?.department?.code || 'SALES',
    designation,
    reportingManager,
    status: emp?.status || user.status || 'ACTIVE',
    verified: Boolean(user.supabaseAuthId) || user.status === 'ACTIVE',
    authProvider: user.supabaseAuthId ? 'Supabase Auth' : 'ERP Credentials',
    lastLoginAt: user.lastLoginAt,
    avatarPath,
    avatarUrl,
    preferences,
    activeSessionsCount: sessions.length,
    sessions,
    roles: (user.userRoles || []).map((ur) => ur.role.name)
  });
}

async function updateSalesProfile(auth, input, req) {
  const prefKey = `user_prefs:${auth.userId}`;
  const nextEmail = input.email !== undefined ? input.email.trim().toLowerCase() : undefined;
  const nextName = input.fullName !== undefined ? input.fullName.trim() : undefined;
  const nextPhone = input.phone !== undefined ? (input.phone ? input.phone.trim() : null) : undefined;

  if (input.avatarPath !== undefined && input.avatarPath !== null && !input.avatarPath.startsWith('sales-avatars/')) {
    throw fail('Invalid profile photo storage path.', 422);
  }

  const existing = await prisma.user.findUnique({
    where: { id: auth.userId },
    include: { employee: true }
  });
  if (!existing) throw fail('Sales profile not found.', 404);

  if (nextEmail && nextEmail !== existing.email.toLowerCase()) {
    const duplicate = await prisma.user.findFirst({
      where: { email: nextEmail, id: { not: auth.userId } },
      select: { id: true }
    });
    if (duplicate) {
      throw fail('An account with this email address already exists.', 409);
    }
    if (existing.supabaseAuthId && supabaseAdmin) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(existing.supabaseAuthId, {
        email: nextEmail,
        email_confirm: true,
        user_metadata: {
          full_name: nextName || existing.fullName,
          erp_user_id: existing.id
        }
      });
      if (error) {
        throw fail(error.message || 'Unable to update authentication email.', 502);
      }
    }
  } else if (nextName && existing.supabaseAuthId && supabaseAdmin) {
    await supabaseAdmin.auth.admin
      .updateUserById(existing.supabaseAuthId, {
        user_metadata: { full_name: nextName, erp_user_id: existing.id }
      })
      .catch(() => null);
  }

  await prisma.$transaction(async (tx) => {
    const userPatch = {};
    if (nextName !== undefined) userPatch.fullName = nextName;
    if (nextEmail !== undefined) userPatch.email = nextEmail;
    if (nextPhone !== undefined) userPatch.phone = nextPhone;
    if (Object.keys(userPatch).length > 0) {
      await tx.user.update({
        where: { id: auth.userId },
        data: userPatch
      });
    }

    if (existing.employee) {
      const empPatch = {};
      if (nextName !== undefined) empPatch.fullName = nextName;
      if (nextEmail !== undefined) empPatch.email = nextEmail;
      if (nextPhone !== undefined) empPatch.phone = nextPhone;
      if (Object.keys(empPatch).length > 0) {
        await tx.employee.update({
          where: { id: existing.employee.id },
          data: empPatch
        });
      }
    }

    if (input.avatarPath !== undefined || (input.preferences && typeof input.preferences === 'object')) {
      const prevPref = await tx.hrSetting.findUnique({ where: { key: prefKey } });
      const prevVal = prevPref?.value && typeof prevPref.value === 'object' ? prevPref.value : {};
      const merged = {
        ...DEFAULT_SALES_PREFS,
        ...prevVal,
        ...(input.preferences || {}),
        ...(input.avatarPath !== undefined ? { avatarPath: input.avatarPath } : {})
      };
      await tx.hrSetting.upsert({
        where: { key: prefKey },
        update: { value: merged, updatedById: auth.userId },
        create: { key: prefKey, value: merged, updatedById: auth.userId }
      });
    }

    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'UPDATE',
        entityType: 'SalesProfile',
        entityId: auth.userId,
        before: { fullName: existing.fullName, email: existing.email, phone: existing.phone },
        after: {
          fullName: nextName ?? existing.fullName,
          email: nextEmail ?? existing.email,
          phone: nextPhone !== undefined ? nextPhone : existing.phone,
          avatarUpdated: input.avatarPath !== undefined
        },
        ipAddress: req.ip,
        userAgent: String(req.get('user-agent') || '').slice(0, 500) || null
      }
    });
  });

  return getSalesProfile(auth);
}

async function changeSalesPassword(auth, input, req) {
  const newPassword = String(input.newPassword || '').trim();
  if (newPassword.length < 8 || newPassword.length > 128) {
    throw fail('New password must be between 8 and 128 characters.', 422);
  }
  if (input.currentPassword === newPassword) {
    throw fail('New password must be different from your current password.', 422);
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, email: true, passwordHash: true, supabaseAuthId: true }
  });
  if (!user) throw fail('Account not found.', 404);

  if (user.passwordHash) {
    const matches = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!matches) throw fail('Current password is incorrect.', 401);
  }

  const newHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);

  if (user.supabaseAuthId && supabaseAdmin) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.supabaseAuthId, {
      password: newPassword
    });
    if (error) throw fail('Unable to update Supabase Auth password.', 502);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: auth.userId },
      data: { passwordHash: newHash }
    });
    await tx.refreshSession.updateMany({
      where: { userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'UPDATE',
        entityType: 'UserPassword',
        entityId: auth.userId,
        after: { selfService: true },
        ipAddress: req.ip,
        userAgent: String(req.get('user-agent') || '').slice(0, 500) || null
      }
    });
  });

  return { message: 'Password updated successfully.' };
}

async function revokeSalesOtherSessions(auth, req) {
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.refreshSession.updateMany({
      where: { userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await tx.auditLog.create({
      data: {
        actorUserId: auth.userId,
        action: 'UPDATE',
        entityType: 'RefreshSession',
        entityId: auth.userId,
        after: { revokedCount: updated.count },
        ipAddress: req.ip,
        userAgent: String(req.get('user-agent') || '').slice(0, 500) || null
      }
    });
    return updated.count;
  });
  return { revokedCount: result, message: 'Active refresh sessions have been revoked.' };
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
  deleteClient,
  createProjectForClient,
  updateProject,
  recordClientPayment,
  listProjects,
  listFollowUps,
  updateFollowUpStatus,
  listOrders,
  listOrdersDirectory,
  getProjectDetails,
  updateProjectStage,
  getOrderDetails,
  createOrder,
  updateOrder,
  listNotifications,
  markAllNotificationsRead,
  createDailyWorkLog,
  getMyDailyWorkLogReminders,
  listMyDailyWorkLogs,
  getMyDailyWorkLogById,
  updateMyDailyWorkLog,
  deleteMyDailyWorkLog,
  getSalesProfile,
  updateSalesProfile,
  changeSalesPassword,
  revokeSalesOtherSessions
};
