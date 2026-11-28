'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layouts/page-header'
import { ArrowLeft, FileText } from 'lucide-react'
import Link from 'next/link'
import { SafeDate } from '@/components/safe-format'

interface Rec { id: string; clientName: string; procedure: string; notes: string; date: string }

export function RecordsView({ slug, records }: { slug: string; records: Rec[] }) {
  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/${slug}/pro`}><Button variant="ghost" size="sm" className="gap-1"><ArrowLeft className="h-4 w-4" /> Voltar</Button></Link>
        <PageHeader title="Prontários" description="Histórico de atendimentos" />
        <div className="space-y-3">
          {(records ?? []).map((r: Rec) => (
            <Card key={r.id}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 mt-0.5"><FileText className="h-4 w-4 text-primary" /></div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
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
          {(records?.length ?? 0) === 0 && <p className="text-center text-muted-foreground">Nenhum prontário registrado</p>}
        </div>
      </div>
    </div>
  )
}
