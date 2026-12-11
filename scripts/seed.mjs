// Sample shelters and pets, inserted through the security rules like any user would. Safe to run twice.
// Run: node --env-file=.env.local scripts/seed.mjs
import { must, signIn } from './accounts.mjs'

// Invented shelters: the names and phone numbers are not real.
const shelters = [
  {
    email: 'refugio1@example.com',
    name: 'Refugio Mate y Ladrido',
    barrio: 'Arroyito',
    phone: '341 000-0001',
    description: 'Somos un grupo de vecinos de Arroyito que empezó con un perro en el patio y ya perdió la cuenta. Acá siempre hay agua caliente para el mate y alguien moviendo la cola.',
    pets: [
      { name: 'Pompón', file: 'perro-tricolor', species: 'dog', sex: 'male', age: '4 años', size: 'medium', daily_portions: 10, story: 'Apareció una noche de tormenta cerca del Gigante, hecho una bola de pelos y barro. Después de tres baños descubrimos que era hermoso. Te mira a los ojos hasta que le rascás la panza, y siempre gana.' },
      { name: 'Vainilla', file: 'cachorra', species: 'dog', sex: 'female', age: '4 meses', size: 'medium', daily_portions: 10, story: 'La más chiquita de la casa. Cada vez que suena el timbre apoya las patitas en la baranda para ver quién llegó. Está aprendiendo a caminar con correa y a no comerse las ojotas. Con las ojotas todavía no hay caso.' },
      { name: 'Roque', file: 'beagle', species: 'dog', sex: 'male', age: '11 años', size: 'medium', story: 'Un abuelo con la cara blanca y el corazón de un cachorro. Vivió toda la vida con una familia que ya no lo podía tener. Busca un sillón, dos vueltas a la plaza por día y alguien con quien envejecer tranquilo.' },
      { name: 'Olivia', file: 'gata-atigrada', species: 'cat', sex: 'female', age: '3 años', size: 'small', story: 'Si dejás de acariciarla, te llama con la patita. Literal: te toca el brazo hasta que seguís. Se lleva bien con otros gatos y es ideal para departamento.' },
      { name: 'Nube', file: 'perra-blanca', species: 'dog', sex: 'female', age: '2 años', size: 'small', status: 'adopted', story: '¡Nube ya tiene familia! Llegó con el pelo hecho un nudo y hoy pasea todas las tardes por la costanera con su nueva humana. Gracias a quienes le llenaron el plato.' },
    ],
  },
  {
    email: 'refugio2@example.com',
    name: 'Casa Bigote Largo',
    barrio: 'Echesortu',
    phone: '341 000-0002',
    description: 'Una casa vieja de Echesortu con patio, parra y demasiados gatos. También recibimos perros, siempre que sepan quién manda.',
    pets: [
      { name: 'Mandarina', file: 'gatito', species: 'cat', sex: 'female', age: '3 meses', size: 'small', daily_portions: 10, story: 'La encontramos arriba de un tapial, maullándole a todo el barrio. Es curiosa, valiente y trepa cortinas a nivel profesional. Se entrega con compromiso de castración.' },
      { name: 'Capitán', file: 'gato-blanco-y-negro', species: 'cat', sex: 'male', age: '7 años', size: 'medium', status: 'in_treatment', story: 'Perdió la vista de un ojo en la calle y se está recuperando de la operación. Pone cara de malo, pero ronronea apenas escucha abrir la lata. Cuando reciba el alta va a estar listo para una casa tranquila.' },
      { name: 'Humo', file: 'gato-gris', species: 'cat', sex: 'male', age: '1 año', size: 'small', story: 'Gris, suave y siempre con sueño. Duerme dieciséis horas y las otras ocho las dedica a pensar dónde va a dormir. El compañero perfecto para estudiar o ver series.' },
      { name: 'Naranjú', file: 'gato-naranja', species: 'cat', sex: 'male', age: '2 años', size: 'medium', story: 'Como el helado de agua: naranja, dulce e imposible de no querer. Vivía en una verdulería y todavía se para al lado de las mandarinas. Muy sociable, se banca chicos y visitas.' },
      { name: 'Lola', file: 'perro-colorado', species: 'dog', sex: 'female', age: '3 años', size: 'small', story: 'Llegó de visita y se quedó a dormir en el piso fresco de la entrada. Convive con nueve gatos sin hacerse drama. Es tranquila, compañera y tiene la cola más linda de Echesortu.' },
    ],
  },
  {
    email: 'refugio3@example.com',
    name: 'La Cucha del Fondo',
    barrio: 'Fisherton',
    phone: '341 000-0003',
    description: 'Tenemos pasto, sombra y cuchas al fondo de un terreno en Fisherton. Rescatamos perros grandes, que son los que más esperan, y a algún gato colado.',
    pets: [
      { name: 'Bruno', file: 'perro-chocolate', species: 'dog', sex: 'male', age: '5 años', size: 'large', daily_portions: 10, story: 'Todos cruzan de vereda hasta que lo conocen. Bruno le tiene miedo a la aspiradora y duerme abrazado a una frazada. Ya sabe sentarse y dar la pata; le falta que alguien lo elija.' },
      { name: 'Ceibo', file: 'perro-crema', species: 'dog', sex: 'male', age: '3 años', size: 'large', story: 'Un caballero. Se sienta derechito a mirar el horizonte como si esperara el colectivo. Le encanta caminar y va al lado sin tirar de la correa: ideal para quien sale a correr al parque.' },
      { name: 'Bigotes', file: 'perro-gris', species: 'dog', sex: 'male', age: '9 años', size: 'large', story: 'Pelo de cantautor, barba de sabio y un diente torcido que se le asoma cuando sonríe. Es grandote, bueno y silencioso. Necesita espacio para estirarse y alguien que lo peine los domingos.' },
      { name: 'Fideo', file: 'perro-dorado', species: 'dog', sex: 'male', age: '6 años', size: 'small', story: 'Patitas cortas y melena de león. Es un poco tímido al principio, pero si te sentás en el piso se acerca solo. Con un pedacito de pan ya es tu amigo para toda la vida.' },
      { name: 'Miel', file: 'gata-ojos-miel', species: 'cat', sex: 'female', age: '4 años', size: 'medium', story: 'La gata que se coló en un refugio de perros y los puso a todos en fila. Independiente, observadora y con los ojos más lindos de Fisherton. Le gusta el jardín y que no la apuren.' },
    ],
  },
]

try {
  for (const { email, pets, ...info } of shelters) {
    const { client } = await signIn({ email, name: info.name, role: 'shelter' })
    const mine = must(await client.rpc('my_shelter_id'), 'find shelter')
    let shelter = mine && must(await client.from('shelters').select('id, status').eq('id', mine).maybeSingle(), 'read shelter')
    if (!shelter) {
      const id = must(await client.rpc('save_my_shelter', {
        p_name: info.name, p_barrio: info.barrio, p_description: info.description, p_phone: info.phone,
        p_contact_name: 'Responsable de prueba', p_address: '', p_links: '', p_cuit: '',
      }), 'create shelter')
      shelter = { id, status: 'pending' }
    }
    // New shelters wait for an admin. Approve them in #/admin, then run this again for their pets.
    if (shelter.status !== 'approved') {
      console.log(`${info.name} (${email}): waiting for approval in #/admin; run the seed again afterwards for its pets`)
      continue
    }

    const existing = must(await client.from('pets').select('name').eq('shelter_id', shelter.id), 'list pets').map((p) => p.name)
    const missing = pets.filter((p) => !existing.includes(p.name))
    // One row shape for all: in a bulk insert, a missing key would become null.
    const rows = missing.map(({ file, ...p }) => ({
      status: 'available', daily_portions: 5, ...p, shelter_id: shelter.id, photo_url: `/pets/${file}.jpg`,
    }))
    if (rows.length) must(await client.from('pets').insert(rows), `add pets to ${info.name}`)
    console.log(`${info.name} (${email}): ${rows.length} pets added, ${existing.length} already there`)
  }
  await signIn({ email: 'adoptante@example.com', name: 'Sofi Adoptante', role: 'adopter' })
  console.log('Adopter ready: adoptante@example.com')
} catch (error) {
  console.error(`\nStopped. ${error.message}`)
  process.exit(1)
}
