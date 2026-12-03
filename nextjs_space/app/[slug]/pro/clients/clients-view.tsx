'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layouts/page-header'
import { MessageCircle, Cake, UserX } from 'lucide-react'
import { SafeDate } from '@/components/safe-format'
import { generateWhatsAppLink } from '@/lib/whatsapp'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { EmptyState } from '@/components/layouts/empty-state'

interface InactiveC { id: string; name: string; phone: string; lastDate: string | null }
interface BirthdayC { id: string; name: string; phone: string; birthday: string }

export function ClientsView({ slug, tenantName, inactive, birthdays }: { slug: string; tenantName: string; inactive: InactiveC[]; birthdays: BirthdayC[] }) {
  return (
    <ProfessionalPanelShell slug={slug} activeSection="clients">
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Clientes" description="Clientes inativos e aniversários" />

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserX className="h-5 w-5 text-destructive" /> Clientes Inativos</CardTitle></CardHeader>
          <CardContent>
            {(inactive?.length ?? 0) === 0 ? <EmptyState className="py-5" icon={<UserX className="h-6 w-6" />} title="Nenhum cliente inativo" /> : (
              <div className="space-y-3">
                {(inactive ?? []).map((c: InactiveC) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/50 p-3">
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Último agendamento: {c.lastDate ? <SafeDate date={c.lastDate} options={{ dateStyle: 'medium' }} /> : 'Nunca'}
                      </p>
                    </div>
                    {c.phone && (
                      <a href={generateWhatsAppLink(c.phone, `Olá ${c.name}! \ud83d\udc4b Sentimos sua falta no ${tenantName}. Que tal agendar um horário? \u2728`)} target="_blank" rel="noopener">
                        <Button size="sm" variant="outline" className="gap-1"><MessageCircle className="h-3 w-3" /> WhatsApp</Button>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Cake className="h-5 w-5 text-primary" /> Aniversários do Mês</CardTitle></CardHeader>
          <CardContent>
            {(birthdays?.length ?? 0) === 0 ? <EmptyState className="py-5" icon={<Cake className="h-6 w-6" />} title="Nenhum aniversário este mês" /> : (
              <div className="space-y-3">
                {(birthdays ?? []).map((c: BirthdayC) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/50 p-3">
                    <div>
                      <p className="font-medium">{c.name} \ud83c\udf82</p>
                      <p className="text-xs text-muted-foreground"><SafeDate date={c.birthday} options={{ day: 'numeric', month: 'long' }} /></p>
                    </div>
                    {c.phone && (
                      <a href={generateWhatsAppLink(c.phone, `Feliz aniversário, ${c.name}! \ud83c\udf89 O ${tenantName} tem um presente especial pra você! \ud83c\udf81`)} target="_blank" rel="noopener">
                        <Button size="sm" variant="outline" className="gap-1"><MessageCircle className="h-3 w-3" /> WhatsApp</Button>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProfessionalPanelShell>
  )
}
