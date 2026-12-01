import { ConfirmClient } from './confirm-client'

export const dynamic = 'force-dynamic'

export default async function ConfirmAppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center bg-background p-4">
      <ConfirmClient appointmentId={id} />
    </main>
  )
}
