-- Keeps shelters from running out of animals during the demo: every minute, a shelter with fewer
-- available pets than its restock_below gets one new invented animal. 0 = off (every new shelter).

create extension if not exists pg_cron;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.shelters add column restock_below int not null default 0 check (restock_below between 0 and 20);
update public.shelters set restock_below = 4
  where name in ('Refugio Mate y Ladrido', 'Casa Bigote Largo', 'La Cucha del Fondo', 'El refugio de Juan');

-- One per photo. {n} is replaced with the animal's name.
create table private.animals (photo text primary key, species text not null, sex text not null, age text not null, size text not null, story text not null);
insert into private.animals values
 ('perro-tricolor','dog','male','3 años','medium','{n} llegó hecho una bola de pelos. Después de tres baños descubrimos que era hermoso, y él también se dio cuenta.'),
 ('cachorra','dog','female','4 meses','medium','{n} todavía tropieza con sus propias patas. Aprende rápido, duerme mucho y ya eligió qué ojota se va a comer.'),
 ('beagle','dog','male','10 años','medium','{n} tiene la cara blanca y el corazón de un cachorro. Busca un sillón y dos vueltas a la plaza por día.'),
 ('perra-blanca','dog','female','2 años','small','{n} apareció con el pelo hecho un nudo y hoy no hay quien la pare. Le encanta la costanera y saluda a todo el mundo.'),
 ('perro-colorado','dog','female','3 años','small','{n} se acuesta en el piso fresco y mira pasar la vida. Tranquila, compañera y con una cola espectacular.'),
 ('perro-chocolate','dog','male','5 años','large','Todos cruzan de vereda hasta que conocen a {n}. Le tiene miedo a la aspiradora y duerme abrazado a una frazada.'),
 ('perro-crema','dog','male','3 años','large','{n} es un caballero: camina al lado sin tirar y se sienta derechito. Ideal para quien sale a correr.'),
 ('perro-gris','dog','male','8 años','large','{n} tiene pelo de cantautor y barba de sabio. Grandote, bueno y silencioso: necesita que lo peinen los domingos.'),
 ('perro-dorado','dog','male','6 años','small','{n} tiene patitas cortas y melena de león. Es tímido al principio, pero si te sentás en el piso se acerca solo.'),
 ('perro-fernet','dog','male','4 años','medium','{n} junta a todos en el patio como si fueran ovejas. Muy inteligente: busca una familia que camine mucho.'),
 ('perra-milonga','dog','female','9 años','medium','A {n} las canas le quedan pintadas y la sonrisa no se le borra nunca. Quiere un almohadón y muchos mimos.'),
 ('perro-choripan','dog','male','2 años','small','{n} es corto, largo y huele un asado a ocho cuadras. Te mira con esos ojos y terminás compartiendo.'),
 ('gata-atigrada','cat','female','3 años','small','Si dejás de acariciar a {n}, te llama con la patita hasta que seguís. Ideal para departamento.'),
 ('gatito','cat','female','3 meses','small','A {n} la encontramos arriba de un tapial, maullándole al barrio entero. Trepa cortinas a nivel profesional.'),
 ('gato-blanco-y-negro','cat','male','7 años','medium','{n} perdió un ojo en la calle pero no el estilo. Pone cara de malo y ronronea apenas abrís la lata.'),
 ('gato-gris','cat','male','1 año','small','{n} duerme dieciséis horas, y las otras ocho piensa dónde va a dormir. Perfecto para ver series.'),
 ('gato-naranja','cat','male','2 años','medium','{n} vivía en una verdulería y se camuflaba entre las mandarinas. Sociable: se banca chicos y visitas.'),
 ('gata-ojos-miel','cat','female','4 años','medium','{n} es independiente y observadora, con los ojos más lindos del barrio. Le gusta el jardín y que no la apuren.'),
 ('gata-dulce','cat','female','3 años','small','{n} cuidaba la puerta de una panadería. Tres colores, muy limpia y cero paciencia para los lunes.'),
 ('gato-alfajor','cat','male','6 años','medium','{n} pasa la tarde al sol con los ojos cerrados y ronronea sin que nadie lo toque. Necesita una ventana grande.'),
 ('gato-chimichurri','cat','male','1 año','small','{n} opina de todo y en voz alta. Si querés silencio, no es tu gato; si querés charla, te va a encantar.'),
 ('conejo-tango','other','male','8 meses','small','{n} tiene orejas largas y pasos cortos. Come pasto, zanahoria y, si te descuidás, los cables.'),
 ('cobaya-medialuna','other','female','1 año','small','{n} chilla de alegría cuando escucha abrir la heladera. Ideal para quien empieza a cuidar animales.');

create table private.animal_names (name text primary key, sex text not null);
insert into private.animal_names select n, 'male' from unnest(array['Mate','Bizcocho','Locro','Tobi','Pancho','Maní','Ñoqui','Simón','Tito','Lunfardo','Coco','Pampero','Gaucho','Rulo','Bandoneón','Chamamé','Garrapiñada','Pochoclo','Toto','Moro','Paraná','Pucho','Zorzal','Quinoto']) n;
insert into private.animal_names select n, 'female' from unnest(array['Yerba','Empanada','Pepa','Frida','Chola','Aceituna','Murga','Zamba','Pastelita','Negrita','Canela','Lupe','Chacarera','Provoleta','Nina','Costanera','Ciruela','Mora','Tota','Frutilla','Cumbia','Trufa']) n;

create function private.restock_shelters() returns int
language plpgsql set search_path = '' as $$
declare
  v_shelter record;
  v_animal private.animals;
  v_name text;
  v_added int := 0;
begin
  for v_shelter in select id, restock_below from public.shelters where restock_below > 0 loop
    if (select count(*) from public.pets where shelter_id = v_shelter.id and status = 'available') >= v_shelter.restock_below then
      continue;
    end if;
    -- Random, preferring photos and names that no available pet is using.
    select a.* into v_animal from private.animals a
      order by exists (select 1 from public.pets p where p.status <> 'adopted' and p.photo_url = '/pets/' || a.photo || '.jpg'), random() limit 1;
    select n.name into v_name from private.animal_names n where n.sex = v_animal.sex
      order by exists (select 1 from public.pets p where p.status <> 'adopted' and p.name = n.name), random() limit 1;
    insert into public.pets (shelter_id, name, species, sex, age, size, daily_portions, photo_url, story)
      values (v_shelter.id, v_name, v_animal.species, v_animal.sex, v_animal.age, v_animal.size, 10,
        '/pets/' || v_animal.photo || '.jpg', replace(v_animal.story, '{n}', v_name));
    v_added := v_added + 1;
  end loop;
  return v_added;
end $$;
revoke execute on function private.restock_shelters() from public;

select cron.schedule('restock-shelters', '* * * * *', 'select private.restock_shelters()');
