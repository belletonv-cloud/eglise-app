import { API, api, expect, test } from './fixtures'

// Chaque action est faite à l'écran, puis relue dans la base : en démo, l'app
// affiche un succès même quand le serveur refuse.

test('un bénévole répond à sa convocation et indique ses disponibilités', async ({ as, request }) => {
  const members = await (await request.get(`${API}/api/members?size=100`, api('admin'))).json()
  const anne = members.data.find((m: any) => m.email === 'member@demo.church')
  // Les appareils testés partagent la base : repartir de préférences vides.
  await request.put(`${API}/api/volunteer-preferences/${anne.id}`, { ...api('admin'), data: { unavailable_dates: [] } })
  const type = await (await request.get(`${API}/api/service-types`, api('admin'))).json()
  const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  const plan = await (await request.post(`${API}/api/plans`, { ...api('admin'), data: { service_type_id: (type.data ?? type)[0].id, date } })).json()

  // Le pasteur convoque Anne depuis la fiche du service.
  const planPage = await as('admin', `/plans/${plan.id}`)
  await planPage.locator('div', { has: planPage.getByRole('heading', { name: /Teams/ }) }).last().getByRole('button').click()
  const select = planPage.locator('select', { has: planPage.getByRole('option', { name: 'Anne Martin' }) })
  await select.selectOption({ label: 'Anne Martin' })
  await select.locator('xpath=ancestor::form').locator('button[type=submit]').click()
  const mine = async () => (await (await request.get(`${API}/api/me/schedule`, api('member'))).json()).find((s: any) => s.plan_id === plan.id)
  await expect.poll(async () => (await mine())?.status).toBe('pending')

  const page = await as('member', '/mon-compte')
  await page.getByRole('button', { name: 'Accepter' }).last().click()
  await expect.poll(async () => (await mine()).status).toBe('confirmed')

  // En démo, « Mon compte » n'a pas le vrai identifiant du membre : on passe
  // par sa fiche, qui affiche le même formulaire.
  const fiche = await as('admin', `/members/${anne.id}`)
  await fiche.getByRole('button', { name: /ajouter une date/i }).click()
  await fiche.locator('input[type=date]').last().fill('2027-08-15')
  await fiche.getByRole('spinbutton').fill('2')
  await fiche.locator('.card', { has: fiche.getByRole('spinbutton') }).getByRole('button', { name: /enregistrer/i }).click()
  await expect.poll(async () => {
    const p = await (await request.get(`${API}/api/volunteer-preferences/${anne.id}`, api('member'))).json()
    return [p.max_services_per_month, p.unavailable_dates]
  }).toEqual([2, '["2027-08-15"]'])
  await request.delete(`${API}/api/plans/${plan.id}`, api('admin'))
})

test('un sondage se crée avec ses choix, et un membre vote puis se ravise', async ({ as, request }, info) => {
  const question = `Repas de Noël ? ${info.project.name} ${Date.now()}`
  const poll = async () => (await (await request.get(`${API}/api/polls`, api('member'))).json()).data.find((p: any) => p.question === question)

  const admin = await as('admin', '/sondages')
  await admin.getByRole('button', { name: /nouveau|créer/i }).first().click()
  await admin.locator('input:not([type=number]):not([type=checkbox])').last().fill(question)
  await admin.locator('textarea').fill('Samedi\nDimanche')
  await admin.getByRole('button', { name: /^(créer|enregistrer)/i }).last().click()
  await expect.poll(async () => (await poll())?.options.map((o: any) => o.label)).toEqual(['Samedi', 'Dimanche'])

  const page = await as('member', '/sondages')
  const card = page.locator('.rounded-xl', { has: page.getByRole('heading', { name: question }) })
  await card.getByText('Dimanche').click()
  const sunday = (await poll()).options[1].id
  await expect.poll(async () => (await poll()).my_votes).toEqual([sunday])
  await card.getByText('Dimanche').click()
  await expect.poll(async () => (await poll()).my_votes).toEqual([])
})

test('un message arrive à son destinataire', async ({ as, request }) => {
  const subject = `Répétition ${Date.now()}`
  const page = await as('admin', '/messages')
  await page.getByPlaceholder(/sujet|objet/i).fill(subject)
  await page.locator('textarea').fill('Rendez-vous à 19 h.')
  await page.locator('.member-picker-area input[type=text]').fill('member@demo')
  await page.locator('.member-picker-area').getByText('Anne Martin').click()
  await page.getByRole('button', { name: /envoyer/i }).click()
  await expect.poll(async () => {
    const inbox = await (await request.get(`${API}/api/messages/inbox`, api('member'))).json()
    return inbox.data.filter((m: any) => m.subject === subject).length
  }).toBe(1)
})
