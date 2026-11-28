import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Iniciando cadastro das credenciais de teste...')

  // 1. Tenants
  const glamourTenant = await prisma.tenant.upsert({
    where: { slug: 'glamourstudio' },
    update: {},
    create: {
      slug: 'glamourstudio',
      name: 'Glamour Studio',
      phone: '(11) 98888-0001',
      address: 'Rua das Flores, 123',
    },
  })

  const kingsTenant = await prisma.tenant.upsert({
    where: { slug: 'barbeariakings' },
    update: {},
    create: {
      slug: 'barbeariakings',
      name: 'Barbearia Kings',
      phone: '(11) 98888-0002',
      address: 'Av. Paulista, 1000',
    },
  })

  // Hashes de senha
  const hashAdmin = await bcrypt.hash('admin123', 10)
  const hashGlamour = await bcrypt.hash('glamour123', 10)
  const hashKings = await bcrypt.hash('kings123', 10)
  const hashPro = await bcrypt.hash('pro123', 10)
  const hashCliente = await bcrypt.hash('cliente123', 10)

  // 2. Super Admin
  await prisma.user.upsert({
    where: { email: 'admin@aura.com' },
    update: { passwordHash: hashAdmin, role: 'SUPER_ADMIN' },
    create: {
      name: 'Super Admin',
      email: 'admin@aura.com',
      passwordHash: hashAdmin,
      role: 'SUPER_ADMIN',
    },
  })

  // 3. Admin Glamour
  await prisma.user.upsert({
    where: { email: 'admin@glamourstudio.com' },
    update: { passwordHash: hashGlamour, role: 'ADMIN', tenantId: glamourTenant.id },
    create: {
      name: 'Admin Glamour Studio',
      email: 'admin@glamourstudio.com',
      passwordHash: hashGlamour,
      role: 'ADMIN',
      tenantId: glamourTenant.id,
    },
  })

  // 4. Admin Kings
  await prisma.user.upsert({
    where: { email: 'admin@barbeariakings.com' },
    update: { passwordHash: hashKings, role: 'ADMIN', tenantId: kingsTenant.id },
    create: {
      name: 'Admin Barbearia Kings',
      email: 'admin@barbeariakings.com',
      passwordHash: hashKings,
      role: 'ADMIN',
      tenantId: kingsTenant.id,
    },
  })

  // 5. Profissional (Camila - Glamour Studio)
  const proUser = await prisma.user.upsert({
    where: { email: 'camila@glamourstudio.com' },
    update: { passwordHash: hashPro, role: 'PROFESSIONAL', tenantId: glamourTenant.id },
    create: {
      name: 'Camila Estética',
      email: 'camila@glamourstudio.com',
      passwordHash: hashPro,
      role: 'PROFESSIONAL',
      tenantId: glamourTenant.id,
    },
  })

  // Vincular registro Professional
  const proRecord = await prisma.professional.upsert({
    where: { userId: proUser.id },
    update: {},
    create: {
      userId: proUser.id,
      tenantId: glamourTenant.id,
      specialties: 'Manicure, Designer de Sobrancelhas',
      bio: 'Especialista em estética facial e cuidados com unhas.',
    },
  })

  // Criar um serviço de exemplo para a profissional
  const existingService = await prisma.service.findFirst({
    where: { professionalId: proRecord.id },
  })
  if (!existingService) {
    await prisma.service.create({
      data: {
        name: 'Design de Sobrancelhas',
        duration: 45,
        price: 65.0,
        professionalId: proRecord.id,
        tenantId: glamourTenant.id,
      },
    })
  }

  // 6. Cliente (Ana Beatriz)
  await prisma.user.upsert({
    where: { email: 'ana.beatriz@email.com' },
    update: { passwordHash: hashCliente, role: 'CLIENT', tenantId: glamourTenant.id },
    create: {
      name: 'Ana Beatriz',
      email: 'ana.beatriz@email.com',
      passwordHash: hashCliente,
      role: 'CLIENT',
      tenantId: glamourTenant.id,
      phone: '(11) 97777-6655',
    },
  })

  console.log('Credenciais e dados de teste criados com sucesso!')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
