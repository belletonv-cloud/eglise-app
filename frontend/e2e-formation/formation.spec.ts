import { API, api, expect, test } from './fixtures'

test('le pasteur voit qui relancer', async ({ as }) => {
  const page = await as('pasteur', '/formation/gestion')
  await page.getByRole('link', { name: 'Suivre les apprenants' }).click()
  const people = page.getByRole('heading', { level: 2 })
  // Élie n'a jamais commencé, Thomas n'est plus venu depuis 26 jours.
  await expect(people.nth(0)).toHaveText('Élie Moreau')
  await expect(people.nth(1)).toHaveText('Thomas Kerbrat')

  await page.getByRole('button', { name: /^À relancer \(2\)/ }).click()
  await expect(people).toHaveText(['Élie Moreau', 'Thomas Kerbrat'])
  await page.getByRole('button', { name: /^Tous/ }).click()
  await page.getByLabel('Rechercher un membre').fill('elie')
  await expect(people).toHaveText(['Élie Moreau'])

  await page.getByRole('link', { name: 'École du disciple' }).click()
  await expect(page.getByRole('row', { name: /Élie Moreau/ })).toContainText('Jamais')
})

test("un apprenant suit l'École du disciple, et le pasteur le voit avancer", async ({ as }, info) => {
  // Chaque appareil joue ce parcours avec une personne encore non inscrite.
  const [who, name] = ({ ordinateur: ['julie', 'Julie Le Gall'], android: ['lea', 'Léa Guillou'], iphone: ['noe', 'Noé Perrin'] } as Record<string, string[]>)[info.project.name]!
  const pastor = await as('pasteur', '/formation/gestion')
  await pastor.getByRole('link', { name: /École du disciple/ }).click()
  await pastor.getByRole('button', { name: 'Apprenants' }).click()
  await pastor.getByLabel('Rechercher un membre').fill(name!.split(' ')[0]!)
  await pastor.getByRole('button', { name: `+ ${name}` }).click()
  await pastor.getByRole('button', { name: 'Inscrire', exact: true }).click()
  await expect(pastor.getByText('1 apprenant inscrit', { exact: true })).toBeVisible()

  const page = await as(who!, '/formation')
  await page.getByRole('listitem').filter({ hasText: 'École du disciple' }).getByRole('link', { name: 'Commencer' }).click()
  await expect(page.getByRole('heading', { name: 'Le salut par la grâce' })).toBeVisible()
  await expect(page.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed/)

  // Deux bonnes réponses sur trois : 67 %, sous les 70 % demandés.
  const submit = page.getByRole('button', { name: 'Valider mes réponses' })
  await expect(submit).toBeDisabled()
  await page.getByLabel('Par nos efforts').check()
  await page.getByLabel('Dieu les a préparées').check()
  await page.getByLabel('Éphésiens', { exact: true }).check()
  await submit.click()
  await expect(page.getByText('67 %, il faut 70 %')).toBeVisible()
  await expect(page.getByText('Faux', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Le salut est un don de Dieu')).toHaveCount(0)

  await page.getByLabel('Par la grâce, au moyen de la foi').check()
  await submit.click()
  await expect(page.getByText('Réussi : 100 %')).toBeVisible()
  await expect(page.getByText('Le salut est un don de Dieu')).toBeVisible()

  // Il part, puis revient : il reprend à la deuxième leçon.
  await page.goto('/formation?demo=1')
  await page.getByRole('listitem').filter({ hasText: 'École du disciple' }).getByRole('link', { name: 'Continuer' }).click()
  await expect(page.getByRole('heading', { name: 'Lire la Bible chaque jour' })).toBeVisible()

  await pastor.goto(pastor.url().split('?')[0] + '?onglet=apprenants&demo=1')
  const row = pastor.getByRole('row', { name: new RegExp(name!) })
  await expect(row).toContainText('1 sur 6')
  await row.getByRole('button', { name: new RegExp(name!) }).click()
  await expect(pastor.getByText(/100 % \(2 essais\)/).first()).toBeVisible()
})

test('un membre rejoint un cours ouvert à tous et le termine', async ({ as }, info) => {
  const who = { ordinateur: 'grace', android: 'marc', iphone: 'elie' }[info.project.name]!
  const page = await as(who, '/formation')
  await page.getByRole('listitem').filter({ hasText: 'Préparation au baptême' }).getByRole('button', { name: "M'inscrire" }).click()
  await page.getByLabel("L'union à la mort").check()
  await page.getByRole('button', { name: 'Valider mes réponses' }).click()
  await page.getByRole('button', { name: /Leçon suivante/ }).click()
  await page.getByRole('button', { name: 'Marquer comme terminée' }).click()
  await expect(page.getByText('Cours terminé')).toBeVisible()

  const name = { grace: 'Grâce Mbemba', marc: 'Marc Leroy', elie: 'Élie Moreau' }[who]!
  await page.getByRole('link', { name: 'Voir mon attestation' }).click()
  const sheet = page.getByRole('article')
  await expect(sheet).toContainText(name)
  await expect(sheet).toContainText('Préparation au baptême')
  // À l'impression, il ne reste que la feuille.
  await page.emulateMedia({ media: 'print' })
  await expect(sheet.getByText(name)).toBeVisible()
  await expect(page.getByRole('button', { name: /Imprimer/ })).toBeHidden()
})

test("une question reçoit sa réponse, et l'apprenant est prévenu", async ({ as }, info) => {
  const question = `Que veut dire « Abba » ? (${info.project.name})`
  const learner = await as('sarah', '/formation/1')
  await learner.getByRole('button', { name: /La prière/ }).click()
  await expect(learner.getByText('Essaie de prier à voix haute')).toBeVisible()
  await learner.getByLabel('Ta question ou ta réflexion').fill(question)
  await learner.getByRole('button', { name: 'Envoyer', exact: true }).click()
  await expect(learner.getByRole('listitem').filter({ hasText: question })).toContainText('Toi')

  const pastor = await as('pasteur', '/formation/gestion')
  await pastor.getByRole('link', { name: /^Questions \(\d+\)/ }).click()
  const thread = pastor.locator('li', { has: pastor.getByRole('heading', { name: 'Sarah Nguyen' }) })
  await expect(thread).toContainText('Attend une réponse')
  const reply = `« Papa », en araméen. (${info.project.name})`
  await thread.getByLabel('Ta réponse à Sarah').fill(reply)
  await thread.getByRole('button', { name: 'Répondre' }).click()
  await expect(thread).toContainText('Répondu')

  // Sur l'accueil, Sarah voit la réponse et son cours en cours.
  const home = await as('sarah', '/')
  await expect(home.getByRole('link', { name: 'Continuer' })).toBeVisible()
  await home.getByRole('link', { name: /Tu as reçu une réponse.*La prière/ }).click()
  await expect(home.getByText(reply)).toBeVisible()
  await home.goto('/formation?demo=1')
  await expect(home.getByRole('heading', { name: 'École du disciple' })).toBeVisible()
  await expect(home.getByText('Tu as reçu une réponse')).toHaveCount(0)
})

test('le message de relance est prêt à envoyer', async ({ as }) => {
  const page = await as('pasteur', '/formation/gestion/apprenants')
  const card = page.locator('li', { has: page.getByRole('heading', { name: 'Thomas Kerbrat' }) })
  const href = (await card.getByRole('link', { name: 'Relancer par e-mail' }).getAttribute('href'))!
  const mail = new URL(href)
  expect(decodeURIComponent(mail.pathname)).toBe('thomas@demo.church')
  expect(mail.searchParams.get('body')).toMatch(/^Bonjour Thomas,[^{}]*École du disciple[^{}]*\/formation\/1/)
})

test('le pasteur prépare un cours en brouillon puis le publie', async ({ as }, info) => {
  const title = `Suivre Jésus (${info.project.name})`
  const page = await as('pasteur', '/formation/gestion')
  await page.getByLabel('Nouveau cours').fill(title)
  await page.getByRole('button', { name: 'Créer le cours' }).click()
  for (const name of ['La croix', 'La résurrection']) {
    await page.getByRole('button', { name: '+ Ajouter une leçon' }).click()
    const form = page.locator('form').last()
    await form.getByLabel('Titre').fill(name)
    if (name === 'La croix') {
      await form.getByRole('button', { name: '+ Ajouter une question' }).click()
      await form.getByRole('textbox', { name: 'Question 1' }).fill('Où Jésus a-t-il été crucifié ?')
      await form.getByLabel('Réponse 1').fill('À Bethléem')
      await form.getByLabel('Réponse 2').fill('À Golgotha')
      await form.getByRole('radio').nth(1).check()
    }
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText(name, { exact: false }).first()).toBeVisible()
    await expect(page.locator('form')).toHaveCount(1)
  }
  await page.getByRole('button', { name: 'Monter : La résurrection' }).click()
  await expect(page.getByText('1. La résurrection')).toBeVisible()

  // Rouvrir la leçon : la bonne réponse enregistrée est toujours cochée.
  await page.getByRole('listitem').filter({ hasText: 'La croix' }).getByRole('button', { name: 'Modifier' }).click()
  await expect(page.locator('form').last().getByRole('radio').nth(1)).toBeChecked()
  await page.getByRole('button', { name: 'Annuler' }).click()

  const learner = await as('david', '/formation')
  await expect(learner.getByText('Préparation au baptême')).toBeVisible()
  await expect(learner.getByText(title)).toHaveCount(0)

  await page.getByRole('checkbox', { name: /Publié/ }).check()
  await page.getByRole('checkbox', { name: /Inscription libre/ }).check()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Enregistré', { exact: true }).first()).toBeVisible()
  await learner.reload()
  await expect(learner.getByText(title)).toBeVisible()
})

test("une panne pendant le quiz se voit, sans perdre les réponses", async ({ as }) => {
  const page = await as('member', '/formation')
  await page.getByRole('listitem').filter({ hasText: 'École du disciple' }).getByRole('link').click()
  await page.getByRole('navigation', { name: 'Leçons' }).getByRole('button', { name: /Le Saint-Esprit/ }).click()
  await page.getByLabel("L'amour").check()
  await page.getByLabel('Être témoins de Jésus').check()
  const submit = page.getByRole('button', { name: 'Valider mes réponses' })

  await page.route('**/quiz', (r) => r.abort())
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Connexion impossible')
  await page.unroute('**/quiz')
  await page.route('**/quiz', (r) => r.fulfill({ status: 500, body: '{}' }))
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Une erreur est survenue')
  await page.unroute('**/quiz')

  await expect(page.getByLabel("L'amour")).toBeChecked()
  await submit.click()
  await expect(page.getByText('Réussi : 100 %')).toBeVisible()

  // Au retour, la réussite est rappelée et le quiz peut être refait.
  await page.goto(page.url() + '&demo=1')
  await expect(page.getByText('Quiz déjà réussi, meilleur score : 100 %')).toBeVisible()
  await expect(submit).toBeVisible()
})

test('un simple membre ne peut ni gérer ni suivre les autres', async ({ as, request }) => {
  for (const path of ['/formation/gestion', '/formation/gestion/1', '/formation/gestion/apprenants', '/formation/gestion/questions']) {
    const page = await as('sarah', path)
    await expect(page.getByText('réservée aux pasteurs')).toBeVisible()
  }
  for (const path of ['/api/courses', '/api/course-learners', '/api/course-messages', '/api/courses/1/learners'])
    expect((await request.get(API + path, api('sarah'))).status(), path).toBe(403)
  // Personne n'ouvre un brouillon.
  expect((await request.get(`${API}/api/member/courses/3`, api('sarah'))).status()).toBe(404)
  expect((await request.get(`${API}/api/courses`)).status()).toBe(401)
})

test('aucun écran ne déborde en largeur', async ({ as }) => {
  for (const [who, path] of [['pasteur', '/formation/gestion'], ['pasteur', '/formation/gestion/1'], ['pasteur', '/formation/gestion/1?onglet=apprenants'], ['pasteur', '/formation/gestion/apprenants'], ['pasteur', '/formation/gestion/questions'], ['sarah', '/formation'], ['sarah', '/formation/1']] as const) {
    const page = await as(who, path)
    await expect(page.getByText(/disciple/i).first()).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
