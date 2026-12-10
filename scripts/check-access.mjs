// Proves the security rules with real accounts. Needs scripts/seed.mjs to have run.
// Run: node --env-file=.env.local scripts/check-access.mjs
// The rules often block by changing zero rows without an error, so checks look at the resulting state.
import { randomUUID } from 'node:crypto'
import { anonClient, must, signIn } from './accounts.mjs'

const TEST_PET = 'Prueba de acceso'
const TEST_DONOR = `prueba-${randomUUID().slice(0, 8)}`
let failures = 0

async function check(name, test) {
  let problem
  try {
    const result = await test()
    if (result !== true) problem = typeof result === 'string' ? result : 'the rule did not hold'
  } catch (error) {
    problem = error.message
  }
  if (problem) failures++
  console.log(problem ? `FAIL  ${name}: ${problem}` : `PASS  ${name}`)
}

const anon = anonClient()
let one, two, adopter
try {
  one = await signIn({ email: 'refugio1@example.com' })
  two = await signIn({ email: 'refugio2@example.com' })
  adopter = await signIn({ email: 'adoptante@example.com' })
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
const [c1, c2, ca] = [one.client, two.client, adopter.client]

const readPet = async (id) => must(await anon.from('pets').select('*').eq('id', id).maybeSingle(), 'read pet')
const requestsOf = async (client, petId) => must(await client.from('adoption_requests').select('id, status').eq('pet_id', petId), 'read requests')
const removeTestPets = async (shelterId) => must(await c1.from('pets').delete().eq('shelter_id', shelterId).like('name', `${TEST_PET}%`), 'clean up')

let shelter1
try {
  const shelterOf = async (u) => must(await anon.from('shelters').select('*').eq('owner_id', u.userId).single(), 'find shelter')
  shelter1 = await shelterOf(one)
  const shelter2 = await shelterOf(two)
  await removeTestPets(shelter1.id) // from a run that was cut short

  const base = { shelter_id: shelter1.id, species: 'other' }
  const [petA, petB] = must(await c1.from('pets').insert([{ ...base, name: `${TEST_PET} A` }, { ...base, name: `${TEST_PET} B` }]).select(), 'shelter 1 adds test pets')
  must(await ca.from('adoption_requests').insert({ pet_id: petA.id, applicant_name: 'Prueba', phone: '341 000-0000' }), 'adopter applies')
  const [request] = await requestsOf(ca, petA.id)

  console.log('\nPets and shelters')
  await check('shelter 2 cannot edit a pet of shelter 1', async () => {
    await c2.from('pets').update({ name: 'hackeado' }).eq('id', petA.id)
    return (await readPet(petA.id))?.name === petA.name
  })
  await check('shelter 2 cannot delete a pet of shelter 1', async () => {
    await c2.from('pets').delete().eq('id', petA.id)
    return (await readPet(petA.id)) !== null
  })
  await check('shelter 2 cannot add a pet to shelter 1', async () => {
    const name = `${TEST_PET} C`
    await c2.from('pets').insert({ ...base, name })
    return must(await anon.from('pets').select('id').eq('shelter_id', shelter1.id).eq('name', name), 'read pets').length === 0
  })
  await check('shelter 1 cannot move its pet to shelter 2', async () => {
    await c1.from('pets').update({ shelter_id: shelter2.id }).eq('id', petB.id)
    return (await readPet(petB.id))?.shelter_id === shelter1.id
  })
  await check('anonymous cannot edit a pet', async () => {
    await anon.from('pets').update({ name: 'hackeado' }).eq('id', petA.id)
    return (await readPet(petA.id))?.name === petA.name
  })
  await check('shelter 2 cannot edit shelter 1', async () => {
    const { error } = await c2.from('shelters').update({ name: shelter1.name }).eq('id', shelter1.id).select().single()
    return error !== null // it changed no row
  })
  await check('adopter cannot create a shelter', async () => {
    await ca.from('shelters').insert({ name: 'Refugio trucho' })
    return must(await anon.from('shelters').select('id').eq('owner_id', adopter.userId), 'read shelters').length === 0
  })
  await check('shelter 2 cannot upload to the photo folder of shelter 1', async () => {
    const path = `${shelter1.id}/access-check-${randomUUID()}.jpg`
    const { error } = await c2.storage.from('pet-photos').upload(path, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: 'image/jpeg' })
    if (!error) return `uploaded; delete pet-photos/${path} by hand`
    return /row-level security/i.test(error.message) || `blocked for another reason: ${error.message}`
  })

  console.log('\nAdoption requests')
  await check('shelter 1 does see the request for its pet', async () => (await requestsOf(c1, petA.id)).length === 1)
  await check('shelter 2 cannot see requests for pets of shelter 1', async () => (await requestsOf(c2, petA.id)).length === 0)
  await check('applying adopts the pet at once, with no confirmation', async () =>
    (await requestsOf(ca, petA.id))[0]?.status === 'accepted' && (await readPet(petA.id))?.status === 'adopted')
  const untouched = async () => (await requestsOf(ca, petA.id))[0]?.status === 'accepted'
  await check('shelter 2 cannot decide a request of shelter 1', async () => {
    await c2.rpc('decide_adoption', { p_request_id: request.id, p_accept: false })
    return untouched()
  })
  await check('adopter cannot edit the status of their request', async () => {
    await ca.from('adoption_requests').update({ status: 'rejected' }).eq('id', request.id)
    return untouched()
  })
  await check('nobody can insert an already accepted request', async () => {
    const row = { pet_id: petB.id, applicant_name: 'Prueba', phone: '341 000-0000', status: 'accepted' }
    for (const client of [anon, ca, c1, c2]) await client.from('adoption_requests').insert(row)
    return (await requestsOf(c1, petB.id)).length === 0
  })

  console.log('\nPrivate data')
  for (const table of ['adoption_requests', 'donations', 'profiles', 'devices']) {
    await check(`anonymous cannot read ${table}`, async () => {
      const { error } = await anon.from(table).select('*').limit(1)
      return error?.code === '42501' || `expected "permission denied", got ${error ? error.message : 'an answer'}`
    })
  }
  await check('signed-in users cannot read devices', async () => {
    const { error } = await c1.from('devices').select('*').limit(1)
    return error?.code === '42501' || `expected "permission denied", got ${error ? error.message : 'an answer'}`
  })
  await check('users only see their own profile', async () => {
    const rows = must(await ca.from('profiles').select('id'), 'read profiles')
    return rows.length === 1 && rows[0].id === adopter.userId
  })
  await check('adopter cannot change their role', async () => {
    await ca.from('profiles').update({ role: 'shelter' }).eq('id', adopter.userId)
    return must(await ca.from('profiles').select('role').eq('id', adopter.userId).single(), 'read profile').role === 'adopter'
  })

  console.log('\nFeeder')
  await check('nobody can insert feedings directly', async () => {
    for (const client of [anon, ca, c1, c2]) await client.from('feedings').insert({ pet_id: petA.id, donor_name: TEST_DONOR })
    return must(await anon.from('feedings').select('id').eq('donor_name', TEST_DONOR), 'read feedings').length === 0
  })
  await check('claim_feeding with a wrong token fails', async () => {
    const { error } = await anon.rpc('claim_feeding', { p_token: 'wrong-token' })
    return error?.message.includes('unknown_device') || `expected unknown_device, got ${error ? error.message : 'an answer'}`
  })

  console.log('\nTwo profiles, one login')
  const rolesOf = async (client) => must(await client.from('profiles').select('role'), 'read profiles').map((p) => p.role).sort().join()
  await check('a shelter login can add an adopter profile', async () => {
    for (const client of [c1, c2]) {
      const { error } = await client.from('profiles').insert({ role: 'adopter', name: 'Prueba' })
      if (error && error.code !== '23505') return error.message // 23505: added on an earlier run
    }
    return (await rolesOf(c1)) === 'adopter,shelter' && (await rolesOf(c2)) === 'adopter,shelter'
  })
  await check('nobody can create a profile for someone else', async () => {
    const { error } = await ca.from('profiles').insert({ id: one.userId, role: 'adopter', name: 'hackeado' })
    return error?.code === '42501' || `expected "permission denied", got ${error ? error.message : 'an answer'}`
  })
  await check('a shelter cannot apply for its own pet', async () => {
    await c1.from('adoption_requests').insert({ pet_id: petB.id, applicant_name: 'Prueba', phone: '341 000-0000' })
    return (await readPet(petB.id)).status === 'available'
  })
  await check('an adopted pet cannot be adopted again', async () => {
    const { error } = await c2.from('adoption_requests').insert({ pet_id: petA.id, applicant_name: 'Prueba', phone: '341 000-0000' })
    return error?.code === '42501' && (await requestsOf(c1, petA.id)).length === 1
  })
  await check('with both profiles, a login adopts elsewhere without it reaching its own inbox', async () => {
    const petC = must(await c1.from('pets').insert({ ...base, name: `${TEST_PET} C` }).select().single(), 'add pet')
    must(await c2.from('adoption_requests').insert({ pet_id: petC.id, applicant_name: 'Prueba', phone: '341 000-0000' }), 'adopt')
    const inbox = must(await c2.from('adoption_requests').select('pet_id, pets!inner(shelter_id)').eq('pets.shelter_id', shelter2.id), 'read inbox')
    return (await readPet(petC.id)).status === 'adopted' && inbox.every((r) => r.pet_id !== petC.id)
  })

  console.log('\nDonations')
  const donate = (pet, amount = 500) => anon.rpc('donate', { p_pet_id: pet.id, p_amount: amount, p_donor_name: TEST_DONOR })
  await check('donating to an adopted pet goes to the fund', async () => must(await donate(petA), 'donate').outcome === 'fund')
  await check('amounts out of range are refused', async () => {
    for (const amount of [0, -500, 99, 1_000_001]) {
      if (!(await donate(petB, amount)).error?.message.includes('invalid_amount')) return `${amount} was accepted`
    }
    return true
  })
  await check('simultaneous donations never pass the daily limit', async () => {
    must(await c1.from('pets').update({ daily_portions: 2 }).eq('id', petB.id), 'set limit')
    const results = await Promise.all(Array.from({ length: 6 }, () => donate(petB)))
    const fed = results.filter((r) => must(r, 'donate').outcome === 'feeding').length
    return fed === 2 || `${fed} portions served, expected 2`
  })

  await check('when two people adopt at the same moment, only one gets the pet', async () => {
    const row = { pet_id: petB.id, applicant_name: 'Prueba', phone: '341 000-0000' }
    const results = await Promise.all([ca, c2].map((client) => client.from('adoption_requests').insert(row)))
    const all = await requestsOf(c1, petB.id)
    return results.filter((r) => !r.error).length === 1 && all.length === 1 && all[0].status === 'accepted'
  })

  console.log('\nImpact page')
  await check('anyone can read totals, and they match', async () => {
    const row = must(await anon.rpc('impact_stats'), 'impact_stats').find((r) => r.shelter_id === shelter1.id)
    const own = must(await c1.from('donations').select('amount').eq('shelter_id', shelter1.id), 'own donations')
    return row.donations === own.length && row.donated === own.reduce((n, d) => n + d.amount, 0)
  })
  await check('totals reveal no donor or applicant', async () => {
    const rows = must(await anon.rpc('impact_stats'), 'impact_stats')
    return Object.keys(rows[0]).sort().join() === 'barrio,donated,donations,meals,name,pending_requests,shelter_id'
  })
} catch (error) {
  failures++
  console.error(`FAIL  could not finish: ${error.message}`)
} finally {
  // Deleting the test pets also deletes their requests and feedings.
  if (shelter1) {
    await removeTestPets(shelter1.id).catch((error) => {
      failures++
      console.error(`FAIL  ${error.message}`)
    })
  }
}

console.log(failures ? `\n${failures} failed` : '\nAll good')
process.exit(failures ? 1 : 0)
