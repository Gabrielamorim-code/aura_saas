import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import { AppointmentConfirmation } from './appointment-confirmation'

export const dynamic = 'force-dynamic'

export default async function ConfirmAppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: {
      tenant: { select: { name: true } },
      professional: { include: { user: { select: { name: true } } } },
      service: { select: { name: true, price: true } },
      coupon: { select: { code: true, type: true, value: true } },
    },
  })
  if (!appointment) notFound()

  const discount = appointment.coupon
    ? Math.min(
      appointment.service.price,
      appointment.coupon.type === 'PERCENT'
        ? appointment.service.price * appointment.coupon.value / 100
        : appointment.coupon.value,
    )
    : 0

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center bg-background p-4">
      <AppointmentConfirmation appointment={{
        id: appointment.id,
        tenantName: appointment.tenant.name,
        professionalName: appointment.professional.user.name,
        serviceName: appointment.service.name,
        date: appointment.date.toISOString(),
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        price: appointment.service.price,
        couponCode: appointment.coupon?.code ?? null,
        discount,
        status: appointment.status,
      }} />
    </main>
  )
}
