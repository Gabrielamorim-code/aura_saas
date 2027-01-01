import net from 'node:net'
import tls from 'node:tls'

interface LeadSignupNotification {
  name: string
  email: string
  document: string
  phone: string
  createdAt: Date
}

interface MailError extends Error {
  code?: string
  smtpCode?: string
  smtpLine?: string
}

interface SmtpConfig {
  host: string
  port: number
  user: string
  pass: string
}

class SmtpSession {
  private buffer = ''
  private lines: string[] = []
  private readonly responses: string[][] = []
  private readonly waiters: Array<{
    resolve: (lines: string[]) => void
    reject: (error: Error) => void
  }> = []
  private readonly onData = (chunk: Buffer | string) => this.receive(chunk.toString())
  private readonly onError = (error: Error) => this.fail(error)
  private readonly onClose = () => this.fail(new Error('SMTP connection closed'))

  constructor(private socket: net.Socket) {
    this.bind()
  }

  private bind() {
    this.socket.on('data', this.onData)
    this.socket.on('error', this.onError)
    this.socket.on('close', this.onClose)
  }

  private receive(chunk: string) {
    this.buffer += chunk
    let newline = this.buffer.indexOf('\n')
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, '')
      this.buffer = this.buffer.slice(newline + 1)
      this.lines.push(line)
      const firstCode = this.lines[0]?.slice(0, 3)
      if (firstCode && /^\d{3}$/.test(firstCode) && line.startsWith(`${firstCode} `)) {
        const response = this.lines
        this.lines = []
        const waiter = this.waiters.shift()
        if (waiter) waiter.resolve(response)
        else this.responses.push(response)
      }
      newline = this.buffer.indexOf('\n')
    }
  }

  private fail(error: Error) {
    for (const waiter of this.waiters.splice(0)) waiter.reject(error)
  }

  readResponse(): Promise<string[]> {
    const response = this.responses.shift()
    if (response) return Promise.resolve(response)
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }))
  }

  write(value: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.write(value, (error) => (error ? reject(error) : resolve()))
    })
  }

  async command(value: string, accepted: number[]): Promise<void> {
    await this.write(`${value}\r\n`)
    const response = await this.readResponse()
    const code = Number(response[response.length - 1]?.slice(0, 3))
    if (!accepted.includes(code)) {
      const error = new Error('SMTP server rejected a command') as MailError
      error.code = `SMTP_REJECTED_${code || 'UNKNOWN'}`
      error.smtpCode = String(code || 'UNKNOWN')
      error.smtpLine = response[response.length - 1]
      throw error
    }
  }

  async startTls(host: string): Promise<void> {
    this.socket.removeListener('data', this.onData)
    this.socket.removeListener('error', this.onError)
    this.socket.removeListener('close', this.onClose)
    const securedSocket = tls.connect({ socket: this.socket, servername: host })
    this.socket = securedSocket
    this.buffer = ''
    this.lines = []
    this.responses.length = 0
    this.bind()
    await new Promise<void>((resolve, reject) => {
      const onSecure = () => {
        securedSocket.removeListener('error', onError)
        resolve()
      }
      const onError = (error: Error) => {
        securedSocket.removeListener('secureConnect', onSecure)
        reject(error)
      }
      securedSocket.once('secureConnect', onSecure)
      securedSocket.once('error', onError)
    })
  }

  destroy(error?: Error) {
    this.socket.destroy(error)
  }
}

function setMailErrorCode(error: unknown, fallback: string): string {
  const code = error && typeof error === 'object' && 'code' in error
    ? (error as { code?: unknown }).code
    : null
  return typeof code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(code) ? code : fallback
}

function redactSecret(value: string, secret: string): string {
  if (!secret) return value
  const encodedSecret = Buffer.from(secret).toString('base64')
  return value
    .split(secret).join('[REDACTED]')
    .split(encodedSecret).join('[REDACTED]')
}

function logMailFailure(provider: string, error: unknown, smtpPass = '') {
  const stack = error instanceof Error ? error.stack : undefined
  const location = stack?.split('\n').find((line) => /mailer\.ts:\d+:\d+/.test(line))?.trim()
    ?? new Error().stack?.split('\n').find((line) => /mailer\.ts:\d+:\d+/.test(line))?.trim()
    ?? 'lib/security/mailer.ts'
  const mailError = error && typeof error === 'object' ? error as MailError : null
  const message = error instanceof Error ? error.message : String(error)
  console.error(`[mailer] ${provider} failure`, {
    code: setMailErrorCode(error, `${provider.toUpperCase()}_ERROR`),
    line: location,
    message: redactSecret(message, smtpPass).slice(0, 400),
    ...(mailError?.smtpCode ? { smtpCode: mailError.smtpCode } : {}),
    ...(mailError?.smtpLine
      ? { smtpLine: redactSecret(mailError.smtpLine, smtpPass).slice(0, 400) }
      : {}),
  })
}

function sanitizedEmailHeader(value: string): string {
  return value.replace(/[\r\n]/g, '').trim()
}

function smtpMailbox(value: string): string {
  const address = /<([^<>]+)>/.exec(value)?.[1] ?? value
  const mailbox = address.trim()
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(mailbox)) {
    const error = new Error('SMTP mailbox is invalid') as MailError
    error.code = 'SMTP_MAILBOX_INVALID'
    throw error
  }
  return mailbox
}

function encodeBase64Lines(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') ?? ''
}

function createNotificationText(input: LeadSignupNotification): string {
  return [
    'Novo cadastro de interesse recebido.',
    '',
    `Nome: ${input.name}`,
    `E-mail: ${input.email}`,
    `Documento: ${input.document}`,
    `WhatsApp: ${input.phone}`,
    `Recebido em: ${input.createdAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
  ].join('\n')
}

async function sendWithResend(
  apiKey: string,
  from: string,
  to: string,
  input: LeadSignupNotification,
): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Novo cadastro de interesse',
      text: createNotificationText(input),
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    const details = await response.text().catch(() => '')
    const error = new Error(
      `Resend rejected the notification${details ? `: ${details.slice(0, 300)}` : ''}`,
    ) as MailError
    error.code = `RESEND_HTTP_${response.status}`
    throw error
  }
}

function openSmtpSocket(host: string, port: number, secure: boolean): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = secure
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port })
    const readyEvent = secure ? 'secureConnect' : 'connect'
    const onTimeout = () => {
      const error = new Error('SMTP connection timed out') as MailError
      error.code = 'SMTP_TIMEOUT'
      socket.removeListener('error', onError)
      socket.removeListener(readyEvent, onReady)
      socket.destroy(error)
      reject(error)
    }
    const onError = (error: Error) => {
      socket.setTimeout(0)
      socket.removeListener(readyEvent, onReady)
      socket.removeListener('timeout', onTimeout)
      reject(error)
    }
    const onReady = () => {
      socket.setTimeout(0)
      socket.removeListener('error', onError)
      socket.removeListener('timeout', onTimeout)
      resolve(socket)
    }
    socket.once('error', onError)
    socket.once(readyEvent, onReady)
    socket.setTimeout(20_000, onTimeout)
  })
}

async function sendWithSmtp(
  config: SmtpConfig,
  from: string,
  to: string,
  input: LeadSignupNotification,
): Promise<void> {
  const { host, port, user, pass } = config
  const secure = port === 465
  const socket = await openSmtpSocket(host, port, secure)
  const session = new SmtpSession(socket)
  const timeout = setTimeout(() => {
    const error = new Error('SMTP operation timed out') as MailError
    error.code = 'SMTP_TIMEOUT'
    session.destroy(error)
  }, 20_000)

  try {
    const greeting = await session.readResponse()
    if (Number(greeting[greeting.length - 1]?.slice(0, 3)) !== 220) {
      const error = new Error('SMTP server greeting rejected') as MailError
      error.code = 'SMTP_GREETING_REJECTED'
      error.smtpCode = greeting[greeting.length - 1]?.slice(0, 3)
      error.smtpLine = greeting[greeting.length - 1]
      throw error
    }

    const hostname = process.env.SMTP_EHLO_NAME?.replace(/[^a-zA-Z0-9.-]/g, '') || 'localhost'
    await session.command(`EHLO ${hostname}`, [250])
    if (!secure) {
      await session.command('STARTTLS', [220])
      await session.startTls(host)
      await session.command(`EHLO ${hostname}`, [250])
    }

    await session.command('AUTH LOGIN', [334])
    await session.command(Buffer.from(user).toString('base64'), [334])
    await session.command(Buffer.from(pass).toString('base64'), [235])

    const fromAddress = smtpMailbox(from)
    const toAddress = smtpMailbox(to)
    await session.command(`MAIL FROM:<${fromAddress}>`, [250])
    await session.command(`RCPT TO:<${toAddress}>`, [250, 251])
    await session.command('DATA', [354])

    const body = createNotificationText(input).replace(/\r?\n/g, '\r\n')
    const message = [
      `From: ${fromAddress}`,
      `To: ${toAddress}`,
      `Subject: =?UTF-8?B?${Buffer.from('Novo cadastro de interesse').toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodeBase64Lines(body),
      '.',
      '',
    ].join('\r\n')
    await session.write(message)
    const accepted = await session.readResponse()
    if (Number(accepted[accepted.length - 1]?.slice(0, 3)) !== 250) {
      const error = new Error('SMTP server rejected the message') as MailError
      error.code = 'SMTP_MESSAGE_REJECTED'
      error.smtpCode = accepted[accepted.length - 1]?.slice(0, 3)
      error.smtpLine = accepted[accepted.length - 1]
      throw error
    }
    await session.command('QUIT', [221])
  } finally {
    clearTimeout(timeout)
    session.destroy()
  }
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim()
  const port = Number(process.env.SMTP_PORT || 465)
  const user = process.env.SMTP_USER?.trim()
  const pass = (process.env.SMTP_PASS ?? '').replace(/\s+/g, '')
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass) {
    return null
  }
  return { host, port, user, pass }
}

export async function sendLeadSignupNotification(input: LeadSignupNotification): Promise<void> {
  const to = process.env.NOTIFICATION_EMAIL?.trim() || process.env.LEAD_SIGNUP_TO?.trim()
  if (!to) {
    const error = new Error('Mail recipient is not configured') as MailError
    error.code = 'MAIL_CONFIG_MISSING'
    logMailFailure('mail', error)
    throw error
  }

  const safeTo = sanitizedEmailHeader(to)
  const resendApiKey = process.env.RESEND_API_KEY?.trim()
  const smtpConfig = getSmtpConfig()

  if (resendApiKey) {
    const resendFrom = sanitizedEmailHeader(
      process.env.RESEND_FROM_EMAIL?.trim()
        || process.env.MAIL_FROM?.trim()
        || 'Aura SaaS <onboarding@resend.dev>',
    )
    try {
      await sendWithResend(resendApiKey, resendFrom, safeTo, input)
      return
    } catch (error) {
      logMailFailure('resend', error)
      if (!smtpConfig) throw error
    }
  }

  if (!smtpConfig) {
    const error = new Error('SMTP configuration is incomplete') as MailError
    error.code = 'SMTP_CONFIG_MISSING'
    logMailFailure('smtp', error)
    throw error
  }

  const smtpFrom = sanitizedEmailHeader(
    process.env.SMTP_FROM?.trim()
      || process.env.MAIL_FROM?.trim()
      || smtpConfig.user,
  )

  try {
    await sendWithSmtp(smtpConfig, smtpFrom, safeTo, input)
  } catch (error) {
    logMailFailure('smtp', error, smtpConfig.pass)
    throw error
  }
}