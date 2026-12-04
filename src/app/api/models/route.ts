import { NextRequest, NextResponse } from 'next/server'
import { listModels, listOfficeProfiles, setProfileModel } from '@/lib/hermes/profiles'
import { assertLocalWriteRequest } from '@/lib/local-guard'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json({ models: await listModels() })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'hermes_unavailable', message: (err as Error).message, status: 503 } },
      { status: 503 },
    )
  }
}

export async function POST(req: NextRequest) {
  const denied = assertLocalWriteRequest(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  const profile = typeof body?.profile === 'string' ? body.profile.trim() : ''
  const model = typeof body?.model === 'string' ? body.model.trim() : ''
  const provider = typeof body?.provider === 'string' ? body.provider.trim() : null

  if (!profile) {
    return NextResponse.json(
      { error: { code: 'invalid_request', message: 'profile wajib', status: 400 } },
      { status: 400 },
    )
  }
  if (!model) {
    return NextResponse.json(
      { error: { code: 'invalid_request', message: 'model wajib', status: 400 } },
      { status: 400 },
    )
  }

  try {
    const known = await listOfficeProfiles()
    if (!known.includes(profile)) {
      return NextResponse.json(
        { error: { code: 'invalid_request', message: `profil "${profile}" tidak ada`, status: 400 } },
        { status: 400 },
      )
    }
    // Resolve provider from the catalogue when the client only sent a model id.
    let prov = provider
    if (!prov) {
      const models = await listModels()
      prov = models.find((m) => m.model === model)?.provider ?? null
    }
    await setProfileModel(profile, model, prov)
    return NextResponse.json({ success: true, profile, model, provider: prov })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'model_set_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}
