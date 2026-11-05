import { NextResponse, type NextRequest } from 'next/server';
import { researchDb } from '@fondealo/research-db';
import { getTeamSession } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import { allowTeamAction } from '@/lib/auth/rate-limit';
import { csvCell } from '@/lib/research/workflow';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const member = await getTeamSession();
  if (!member || member.status !== 'Active')
    return NextResponse.json(
      { error: 'No autenticado.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  if (!canPerform(member.roles, 'export.create'))
    return NextResponse.json(
      { error: 'No autorizado.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  if (!(await allowTeamAction(member.id, 'export.create', 10)))
    return NextResponse.json(
      { error: 'Límite temporal de exportaciones alcanzado.' },
      { status: 429, headers: { 'Cache-Control': 'no-store' } },
    );
  const studyId = request.nextUrl.searchParams.get('study')?.slice(0, 64) ?? '';
  const study = await researchDb.researchStudy.findUnique({
    where: { id: studyId },
    select: { title: true, id: true },
  });
  if (!study)
    return NextResponse.json(
      { error: 'Estudio no encontrado.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  const participants = await researchDb.researchParticipant.findMany({
    where: { studyId },
    include: { assignedTo: { select: { displayName: true } } },
    orderBy: { createdAt: 'asc' },
    take: 5001,
  });
  if (participants.length > 5000)
    return NextResponse.json(
      { error: 'El estudio supera el límite de exportación de 5,000 filas.' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } },
    );
  const header = [
    'codigo_participante',
    'segmento',
    'etapa',
    'constitucion',
    'detonante_anonimizado',
    'estado',
    'responsable',
    'creado_en',
  ];
  const rows = participants.map((p) => [
    p.participantCode,
    p.segment,
    p.businessStage,
    p.registrationStatus,
    p.researchTrigger,
    p.status,
    p.assignedTo?.displayName,
    p.createdAt.toISOString(),
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  await researchDb.teamAuditEvent.create({
    data: {
      actorId: member.id,
      action: 'research.export.created',
      entityType: 'ResearchStudy',
      entityId: study.id,
      metadata: { rowCount: participants.length, includesContactData: false },
    },
  });
  return new NextResponse(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="fondealo-research-${study.id}.csv"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
