'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHeader } from '@/components/layouts/page-header'
import { FileText } from 'lucide-react'
import { SafeDate } from '@/components/safe-format'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { EmptyState } from '@/components/layouts/empty-state'

interface Rec { id: string; clientName: string; procedure: string; notes: string; date: string }

export function RecordsView({ slug, records }: { slug: string; records: Rec[] }) {
  return (
    <ProfessionalPanelShell slug={slug} activeSection="records">
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Prontários" description="Histórico de atendimentos" />
        <div className="space-y-3">
          {(records ?? []).map((r: Rec) => (
            <Card key={r.id}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 mt-0.5"><FileText className="h-4 w-4 text-primary" /></div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{r.clientName}</p>
                      <span className="text-xs text-muted-foreground"><SafeDate date={r.date} options={{ dateStyle: 'medium' }} /></span>
                    </div>
                    <p className="text-sm font-medium text-primary mt-1">{r.procedure}</p>
                    {r.notes && <p className="text-sm text-muted-foreground mt-1">{r.notes}</p>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {(records?.length ?? 0) === 0 && <EmptyState icon={<FileText className="h-6 w-6" />} title="Nenhum prontuário registrado" description="Os registros de atendimento aparecerão aqui." />}
        </div>
      </div>
    </ProfessionalPanelShell>
  )
}
