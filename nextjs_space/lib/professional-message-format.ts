interface ProfessionalMessageValues {
  clientName: string
  professionalName: string
  serviceName: string
  date: string
  startTime: string
}

export function formatProfessionalMessage(
  template: string,
  values: ProfessionalMessageValues,
) {
  const dateValue = new Date(`${values.date.slice(0, 10)}T12:00:00-03:00`)
  const timeValue = new Date(`${values.date.slice(0, 10)}T${values.startTime}:00-03:00`)
  const date = dateValue.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'full',
  })
  const time = timeValue.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  })
  const substitutions: Record<string, string> = {
    cliente: values.clientName,
    profissional: values.professionalName,
    servico: values.serviceName,
    data: date,
    horario: time,
  }

  return template.replace(/\{(cliente|profissional|servico|data|horario)\}/g, (_match, key: string) => substitutions[key])
}
