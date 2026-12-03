export const DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE =
  'Olá, {{cliente}}! Confirme seu agendamento de {{procedimento}} para {{data}}, às {{hora}}. Acesse: {{link}}'

export const APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE = 'APPOINTMENT_CONFIRMATION'

interface ConfirmationMessageValues {
  clientName: string
  serviceName: string
  couponCode: string | null
  date: string
  startTime: string
  confirmationLink: string
}

export function buildAppointmentConfirmationMessage(
  template: string,
  values: ConfirmationMessageValues,
) {
  const appointmentDate = new Date(`${values.date.slice(0, 10)}T12:00:00-03:00`)
  const appointmentDateTime = new Date(
    `${values.date.slice(0, 10)}T${values.startTime}:00-03:00`,
  )
  const date = appointmentDate.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'full',
  })
  const time = appointmentDateTime.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  })
  const containsLinkPlaceholder = template.includes('{{link}}')
  const message = template
    .replace(/\{\{cliente\}\}/g, values.clientName)
    .replace(/\{\{procedimento\}\}/g, values.serviceName)
    .replace(/\{\{cupom\}\}/g, values.couponCode || 'Nenhum cupom')
    .replace(/\{\{data\}\}/g, date)
    .replace(/\{\{hora\}\}/g, time)
    .replace(/\{\{link\}\}/g, values.confirmationLink)
    .trim()

  return containsLinkPlaceholder
    ? message
    : `${message}\n\nLink para confirmação: ${values.confirmationLink}`
}
