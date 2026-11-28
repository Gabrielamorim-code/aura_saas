export function generateWhatsAppLink(phone: string, message: string): string {
  const cleanPhone = phone?.replace(/\D/g, '') ?? ''
  const encodedMessage = encodeURIComponent(message ?? '')
  return `https://wa.me/${cleanPhone}?text=${encodedMessage}`
}

export const defaultTemplates = {
  inactive: 'Olá {nome}! 👋 Sentimos sua falta no {salao}. Que tal agendar um horário? Temos novidades especiais esperando por você! ✨',
  birthday: 'Feliz aniversário, {nome}! 🎉🎂 O {salao} preparou um presente especial para você: {cupom}. Agende agora e aproveite! 🎁',
  reminder: 'Olá {nome}! Lembrete: você tem um agendamento amanhã às {horario} com {profissional} no {salao}. Te esperamos! 😊',
}
