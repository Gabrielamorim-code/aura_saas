import type { Prisma, Tenant } from '@prisma/client'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

type DemoTenant = Pick<Tenant, 'id' | 'slug'>

function getSaoPauloCalendarDate(date: string, offsetDays: number) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + offsetDays))
}

export async function seedDemoTenant(
  tx: Prisma.TransactionClient,
  tenant: DemoTenant,
  passwordHash: string,
) {
  const emailSuffix = tenant.slug

  const adminEmail = `admin.${emailSuffix}@demo.aura`
  await tx.user.create({
    data: {
      name: 'Admin do Studio Aura',
      email: adminEmail,
      passwordHash,
      role: 'ADMIN',
      tenantId: tenant.id,
      phone: '(11) 90000-0000',
    },
  })

  const camilaUser = await tx.user.create({
    data: {
      name: 'Camila Silva',
      email: `camila.${emailSuffix}@demo.aura`,
      passwordHash,
      role: 'PROFESSIONAL',
      tenantId: tenant.id,
      phone: '(11) 90000-0001',
    },
  })
  const camila = await tx.professional.create({
    data: {
      userId: camilaUser.id,
      tenantId: tenant.id,
      specialties: 'Cabelos & Colorimetria',
      bio: 'Especialista em cortes, finalização e tratamentos capilares.',
    },
  })

  const marianaUser = await tx.user.create({
    data: {
      name: 'Mariana Costa',
      email: `mariana.${emailSuffix}@demo.aura`,
      passwordHash,
      role: 'PROFESSIONAL',
      tenantId: tenant.id,
      phone: '(11) 90000-0002',
    },
  })
  const mariana = await tx.professional.create({
    data: {
      userId: marianaUser.id,
      tenantId: tenant.id,
      specialties: 'Estética Facial & Sobrancelhas',
      bio: 'Atendimento especializado em estética facial e design de sobrancelhas.',
    },
  })

  await tx.schedule.createMany({
    data: [camila.id, mariana.id].flatMap((professionalId) =>
      [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        professionalId,
        tenantId: tenant.id,
        dayOfWeek,
        startTime: '09:00',
        endTime: '18:00',
      })),
    ),
  })

  const haircut = await tx.service.create({
    data: {
      professionalId: camila.id,
      tenantId: tenant.id,
      name: 'Corte Feminino & Finalização',
      description: 'Corte personalizado com finalização profissional.',
      duration: 60,
      price: 120,
    },
  })
  const hydration = await tx.service.create({
    data: {
      professionalId: camila.id,
      tenantId: tenant.id,
      name: 'Hidratação Profunda & Escova',
      description: 'Tratamento nutritivo seguido de escova.',
      duration: 45,
      price: 95,
    },
  })
  const eyebrows = await tx.service.create({
    data: {
      professionalId: mariana.id,
      tenantId: tenant.id,
      name: 'Design de Sobrancelhas com Henna',
      description: 'Design personalizado com aplicação de henna.',
      duration: 40,
      price: 65,
    },
  })
  const facial = await tx.service.create({
    data: {
      professionalId: mariana.id,
      tenantId: tenant.id,
      name: 'Limpeza de Pele Completa',
      description: 'Limpeza, extração, máscara e hidratação facial.',
      duration: 90,
      price: 160,
    },
  })

  const juliana = await tx.user.create({
    data: {
      name: 'Juliana Mendes',
      email: `juliana.${emailSuffix}@demo.aura`,
      passwordHash,
      role: 'CLIENT',
      tenantId: tenant.id,
      primaryProId: camila.id,
      phone: '(11) 90000-0011',
    },
  })
  const beatriz = await tx.user.create({
    data: {
      name: 'Beatriz Oliveira',
      email: `beatriz.${emailSuffix}@demo.aura`,
      passwordHash,
      role: 'CLIENT',
      tenantId: tenant.id,
      primaryProId: mariana.id,
      phone: '(11) 90000-0012',
    },
  })
  const fernanda = await tx.user.create({
    data: {
      name: 'Fernanda Lima',
      email: `fernanda.${emailSuffix}@demo.aura`,
      passwordHash,
      role: 'CLIENT',
      tenantId: tenant.id,
      primaryProId: camila.id,
      phone: '(11) 90000-0013',
    },
  })

  const saoPauloToday = getSaoPauloDateTime().date
  const today = getSaoPauloCalendarDate(saoPauloToday, 0)
  const tomorrow = getSaoPauloCalendarDate(saoPauloToday, 1)
  const appointments = [
    {
      clientId: juliana.id,
      professionalId: camila.id,
      serviceId: haircut.id,
      date: today,
      startTime: '10:00',
      endTime: '11:00',
      status: 'COMPLETED' as const,
      notes: 'Cliente fictícia para demonstração.',
    },
    {
      clientId: beatriz.id,
      professionalId: mariana.id,
      serviceId: facial.id,
      date: today,
      startTime: '14:00',
      endTime: '15:30',
      status: 'CONFIRMED' as const,
    },
    {
      clientId: fernanda.id,
      professionalId: camila.id,
      serviceId: hydration.id,
      date: tomorrow,
      startTime: '10:30',
      endTime: '11:15',
      status: 'PENDING' as const,
    },
    {
      clientId: juliana.id,
      professionalId: mariana.id,
      serviceId: eyebrows.id,
      date: tomorrow,
      startTime: '15:00',
      endTime: '15:40',
      status: 'CONFIRMED' as const,
    },
  ]

  let completedAppointmentId: string | null = null
  for (const appointment of appointments) {
    const created = await tx.appointment.create({
      data: { ...appointment, tenantId: tenant.id },
    })
    if (appointment.status === 'COMPLETED') completedAppointmentId = created.id
  }

  await tx.clientRecord.create({
    data: {
      clientId: juliana.id,
      professionalId: camila.id,
      tenantId: tenant.id,
      appointmentId: completedAppointmentId,
      procedure: 'Corte Feminino & Finalização',
      notes: 'Registro fictício: prefere camadas suaves e finalização com pouco volume.',
    },
  })

  await tx.coupon.create({
    data: {
      professionalId: camila.id,
      tenantId: tenant.id,
      code: 'BEMVINDA10',
      type: 'PERCENT',
      value: 10,
      singleUsePerClient: true,
      maxUses: 100,
      active: true,
    },
  })

  await tx.professionalMessageTemplate.createMany({
    data: [
      {
        tenantId: tenant.id,
        professionalId: camila.id,
        name: 'Lembrete 24h — Confirmado',
        content:
          'Olá, {cliente}! Seu horário com {profissional} para {servico} está confirmado para {data}, às {horario}. Até breve!',
      },
      {
        tenantId: tenant.id,
        professionalId: mariana.id,
        name: 'Pós-Atendimento & Feedback',
        content:
          'Olá, {cliente}! Foi um prazer receber você. Como foi seu atendimento de {servico} com {profissional}? Adoraríamos saber sua opinião!',
      },
    ],
  })

  return { adminEmail }
}
