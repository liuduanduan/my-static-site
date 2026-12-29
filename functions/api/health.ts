export const onRequestGet: PagesFunction = async () =>
  Response.json({ ok: true, service: 'open-source-discovery' })
