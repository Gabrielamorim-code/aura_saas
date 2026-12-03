'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Copy, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/layouts/page-header'
import {
  ProfessionalPanelShell,
  TenantAdminSettingsShell,
} from '@/components/layouts/professional-panel-shell'
import { EmptyState } from '@/components/layouts/empty-state'

interface ProfessionalMessage {
  id: string
  name: string
  content: string
  professionalId: string
  professionalName: string
  createdAt: string
  updatedAt: string
}

interface ProfessionalOption {
  id: string
  name: string
}

const placeholders = [
  { label: 'Cliente', token: '{cliente}' },
  { label: 'Profissional', token: '{profissional}' },
  { label: 'Serviço', token: '{servico}' },
  { label: 'Data', token: '{data}' },
  { label: 'Horário', token: '{horario}' },
]

export function MessagesClient({
  slug,
  role,
  professionalId,
  professionals,
  initialMessages,
}: {
  slug: string
  role: string
  professionalId: string | null
  professionals: ProfessionalOption[]
  initialMessages: ProfessionalMessage[]
}) {
  const router = useRouter()
  const [messages, setMessages] = useState(initialMessages)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ProfessionalMessage | null>(null)
  const [deleting, setDeleting] = useState<ProfessionalMessage | null>(null)
  const [name, setName] = useState('')
  const [content, setContent] = useState('')
  const [selectedProfessionalId, setSelectedProfessionalId] = useState(
    professionalId ?? professionals[0]?.id ?? '',
  )
  const [saving, setSaving] = useState(false)
  const [deletingMessage, setDeletingMessage] = useState(false)
  const contentRef = useRef<HTMLTextAreaElement>(null)
  const canChooseProfessional = role !== 'PROFESSIONAL'

  useEffect(() => {
    setMessages(initialMessages)
  }, [initialMessages])

  function openCreateDialog() {
    setEditing(null)
    setName('')
    setContent('')
    setSelectedProfessionalId(professionalId ?? professionals[0]?.id ?? '')
    setDialogOpen(true)
  }

  function openEditDialog(message: ProfessionalMessage) {
    setEditing(message)
    setName(message.name)
    setContent(message.content)
    setSelectedProfessionalId(message.professionalId)
    setDialogOpen(true)
  }

  function insertPlaceholder(token: string) {
    const textarea = contentRef.current
    const start = textarea?.selectionStart ?? content.length
    const end = textarea?.selectionEnd ?? start
    const nextContent = content.slice(0, start) + token + content.slice(end)
    setContent(nextContent)
    requestAnimationFrame(() => {
      textarea?.focus()
      textarea?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  async function saveMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !content.trim()) {
      toast.error('Preencha o nome e o conteúdo da mensagem.')
      return
    }
    if (canChooseProfessional && !selectedProfessionalId) {
      toast.error('Selecione o profissional responsável pela mensagem.')
      return
    }

    setSaving(true)
    try {
      const response = await fetch(
        `/api/tenant/${slug}/professional-messages${editing ? `/${editing.id}` : ''}`,
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            content,
            professionalId: professionalId ?? selectedProfessionalId,
          }),
        },
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível salvar a mensagem.')
      const savedMessage: ProfessionalMessage = {
        id: data.id,
        name: data.name,
        content: data.content,
        professionalId: data.professionalId,
        professionalName: data.professional.user.name,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      }
      setMessages((current) =>
        editing
          ? current.map((message) => (message.id === savedMessage.id ? savedMessage : message))
          : [savedMessage, ...current],
      )
      setDialogOpen(false)
      toast.success(editing ? 'Mensagem atualizada.' : 'Mensagem cadastrada.')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar a mensagem.')
    } finally {
      setSaving(false)
    }
  }

  async function copyMessage(message: ProfessionalMessage) {
    try {
      await navigator.clipboard.writeText(message.content)
      toast.success('Texto copiado.')
    } catch {
      toast.error('Não foi possível copiar o texto.')
    }
  }

  async function deleteMessage() {
    if (!deleting) return
    setDeletingMessage(true)
    try {
      const response = await fetch(
        `/api/tenant/${slug}/professional-messages/${deleting.id}`,
        { method: 'DELETE' },
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível excluir a mensagem.')
      setMessages((current) => current.filter((message) => message.id !== deleting.id))
      setDeleting(null)
      toast.success('Mensagem excluída.')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao excluir a mensagem.')
    } finally {
      setDeletingMessage(false)
    }
  }

  const panelContent = (
    <div className="space-y-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <Button asChild variant="ghost" size="sm" className="gap-1">
          <Link href={`/${slug}/pro`}>
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
        </Button>
        <PageHeader
          title="Mensagens personalizadas"
          description="Crie textos reutilizáveis para a comunicação com seus clientes."
          actions={
            <Button onClick={openCreateDialog} className="gap-2" disabled={!professionals.length}>
              <Plus className="h-4 w-4" /> Nova mensagem
            </Button>
          }
        />

        {messages.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {messages.map((message) => (
              <Card key={message.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-start justify-between gap-3 text-lg">
                    <span className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 shrink-0 text-primary" />
                      {message.name}
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {message.professionalName}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="line-clamp-4 min-h-20 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                    {message.content}
                  </p>
                  <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                    <Button variant="outline" size="sm" onClick={() => copyMessage(message)}>
                      <Copy className="mr-2 h-4 w-4" /> Copiar texto
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEditDialog(message)}>
                      <Pencil className="mr-2 h-4 w-4" /> Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Excluir ${message.name}`}
                      onClick={() => setDeleting(message)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent>
              <EmptyState
                icon={<MessageSquare className="h-8 w-8" />}
                title="Nenhuma mensagem cadastrada"
                description="Crie uma mensagem para reutilizar na comunicação com seus clientes."
                detail={!professionals.length ? 'Cadastre um profissional antes de criar mensagens.' : undefined}
                className="border-0 bg-transparent py-4"
              />
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar mensagem' : 'Cadastrar mensagem'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveMessage} className="space-y-4">
            {canChooseProfessional && (
              <div className="space-y-2">
                <Label htmlFor="message-professional">Profissional</Label>
                <Select value={selectedProfessionalId} onValueChange={setSelectedProfessionalId}>
                  <SelectTrigger id="message-professional">
                    <SelectValue placeholder="Selecione o profissional" />
                  </SelectTrigger>
                  <SelectContent>
                    {professionals.map((professional) => (
                      <SelectItem key={professional.id} value={professional.id}>
                        {professional.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="message-name">Nome da mensagem</Label>
              <Input
                id="message-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                placeholder="Ex.: Lembrete 24h"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="message-content">Mensagem</Label>
              <div className="flex flex-wrap gap-2">
                {placeholders.map((placeholder) => (
                  <Button
                    key={placeholder.token}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => insertPlaceholder(placeholder.token)}
                  >
                    {placeholder.label}
                  </Button>
                ))}
              </div>
              <Textarea
                id="message-content"
                ref={contentRef}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                maxLength={5000}
                rows={7}
                placeholder="Digite o texto da mensagem..."
                required
              />
              <div className="flex justify-between gap-4 text-xs text-muted-foreground">
                <span>Clique em uma variável para inseri-la na posição do cursor.</span>
                <span>{content.length}/5000</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar mensagem'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir mensagem personalizada?</AlertDialogTitle>
            <AlertDialogDescription>
              A mensagem “{deleting?.name}” será removida permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingMessage}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingMessage}
              onClick={(event) => {
                event.preventDefault()
                void deleteMessage()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingMessage ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )

  return role === 'PROFESSIONAL'
    ? <ProfessionalPanelShell slug={slug} activeSection="messages">{panelContent}</ProfessionalPanelShell>
    : <TenantAdminSettingsShell slug={slug}>{panelContent}</TenantAdminSettingsShell>
}
