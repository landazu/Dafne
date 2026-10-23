# Prompts para las ilustraciones de Dafne (22 oct 2026)

Para que la app deje de verse "hecha en casa", todas las ilustraciones tienen que
parecer del mismo artista que hizo a Dafne. Por eso cada prompt empieza con el
mismo **bloque de estilo**. Los prompts van en inglés porque los generadores de
imágenes responden mejor así.

**Cómo usarlos**
- Copia el bloque de estilo y, debajo, el prompt de la imagen.
- Si tu herramienta lo permite, adjunta una imagen de Dafne (por ejemplo
  `paciente/dafne/neutral.webp`) como referencia de estilo.
- Genera 3 o 4 versiones y elige la que más se parezca al resto.
- Guárdalas en `diseno/ilustraciones-originales/` con el nombre indicado y
  avísame: yo las convierto a `.webp`, las ajusto de tamaño y las conecto.

---

## Bloque de estilo (va siempre primero)

```
Soft 3D clay illustration in the exact style of a kawaii mascot: rounded,
pillowy shapes, smooth matte surfaces with subtle soft highlights, gentle
gradients, no hard outlines. Calm, warm, safe mood for a mental-health app.
Limited palette: deep slate blue (#3A5170) fading into olive green (#8E9668),
warm cream (#F5F2EA), soft sage, small touches of muted terracotta (#A9553A)
only when needed. Rosy cheeks, brown eyes where there are faces. Minimal,
uncluttered composition with lots of empty space. No text, no letters, no
logos, no hands or fingers on any character. Isolated on a plain transparent
(or pure white) background, soft contact shadow only.
```

**Persona genérica** (cuando aparece alguien en una escena): usa siempre esta
descripción, para que sea el mismo personaje en todas:

```
a small, round, genderless little person made of soft clay, cream-colored
body, simple calm face with closed-curve eyes and rosy cheeks, no hands
(arms end in soft rounded nubs), no hair details
```

---

## 1. Metáforas de ACT (formato horizontal 2:1, 1600 × 800)

**metafora-autobus.png** · Los pasajeros del autobús
```
[STYLE BLOCK] A cute rounded clay bus driving calmly along a gentle road,
seen from the side. The little person [GENERIC PERSON] is at the steering
wheel, looking ahead, serene. Inside, a few small soft blob-shaped passengers
with grumpy or worried expressions lean toward the driver, but the driver keeps
driving. Road curves toward a soft olive-green hill with a small sunrise.
Peaceful, not scary.
```

**metafora-arenas.png** · Arenas movedizas
```
[STYLE BLOCK] A calm sandy area with soft wavy sand texture in cream and sage.
The little person [GENERIC PERSON] lies relaxed, arms and legs spread like a
starfish, floating on top of the sand instead of sinking, eyes closed and
peaceful. A few soft ripples around. A small bank with olive grass nearby.
```

**metafora-cielo.png** · El cielo y el clima
```
[STYLE BLOCK] A wide, soft sky scene in slate-blue gradient. On one side a
small grey rain cloud with gentle drops, in the middle a fluffy cream cloud,
on the other side a soft warm sun. All of it held inside a large, calm,
endless sky. Tiny olive hills at the bottom edge. The sky feels bigger than
any weather.
```

**metafora-cuerda.png** · La cuerda y el monstruo
```
[STYLE BLOCK] The little person [GENERIC PERSON] on the left edge of a small
soft gap, a rope lying loose on the ground (just dropped, relaxed). On the
right, a round, fuzzy, slightly grumpy but harmless monster in muted lavender,
holding the other end with nub arms, looking surprised. The little person
looks relieved and calm. Gentle, a bit humorous, never frightening.
```

**hojas-rio.png** · Hojas en el río (fondo del ejercicio, 2:1)
```
[STYLE BLOCK] Top-down soft view of a calm, gently flowing river in sage and
blue-green, with soft clay riverbanks of olive grass on top and bottom edges.
The water area in the middle is mostly empty and smooth (leaves will be
animated on top of it later). Very calm, very simple.
```

## 2. Ejercicios de CFT (formato horizontal 2:1, 1600 × 800)

**cft-lugar.png** · Un lugar que te calma
```
[STYLE BLOCK] A cozy, safe little place: a soft rounded nook by a calm lake at
golden hour, a small cushion, a gentle tree with olive leaves, warm light.
No people. Inviting, protected, quiet.
```

**cft-yo-compasivo.png** · Tu yo compasivo
```
[STYLE BLOCK] Two versions of the little person [GENERIC PERSON]: a smaller one
sitting down, a bit sad, and a slightly larger, warm, glowing version of the
same person sitting beside it, leaning in kindly, with a soft halo of warm
light around both. Tender, protective, not religious.
```

**dafne-tranquila.png** · Dafne con los ojos cerrados (para la respiración)
```
[STYLE BLOCK] The exact same character as the attached reference (round cream
face inside a blue-to-olive ring, three olive leaves on top, rosy cheeks), but
with both eyes peacefully closed (soft downward curves with lashes), a tiny
calm smile, relaxed eyebrows, breathing in. Same framing and size as the
reference. Square, 1024 × 1024.
```

## 3. Íconos de los grupos de recursos (cuadrado 1:1, 512 × 512)

Pequeñas ilustraciones para encabezar cada grupo de la lista de recursos.

```
[STYLE BLOCK] Small spot illustration, centered, single object, lots of
padding:
- recursos-calmar.png: a soft cream cloud with a gentle slate-blue wave of breath flowing out of it.
- recursos-sentir.png: a round clay wheel split in eight soft pastel slices.
- recursos-distancia.png: one olive leaf floating on a tiny calm stream.
- recursos-amabilidad.png: two soft rounded shapes leaning into each other with a warm glow.
- recursos-relaciones.png: two small speech bubbles, one cream and one sage, gently overlapping.
- recursos-rumbo.png: a small clay compass with an olive-green needle pointing up.
```
(Genera cada uno por separado, con el bloque de estilo delante.)

## 4. Estados (cuadrado 1:1, 1024 × 1024)

**dafne-descansa.png** · Cuando no hay nada pendiente
```
[STYLE BLOCK] The same Dafne character as the reference, eyes half-closed and
content, resting on a small soft cream cloud, a tiny leaf drifting nearby.
Peaceful "all done for now" feeling.
```

**dafne-sin-conexion.png** · Sin conexión o error
```
[STYLE BLOCK] The same Dafne character as the reference, with a gentle,
slightly puzzled but reassuring expression, a small soft grey cloud with a
tiny unplugged cable shape floating beside her. Calm, not alarming.
```

## 5. Ícono de la app y pantalla de arranque

**icono-app.png** (1024 × 1024, sin transparencia, fondo crema #F5F2EA)
```
[STYLE BLOCK] App icon: the Dafne character's face (as in the reference)
centered and filling about 70% of a cream square, no text, simple enough to
read at small size. Background solid warm cream #F5F2EA, no shadow at edges.
```

**arranque.png** (1290 × 2796, fondo crema)
```
[STYLE BLOCK] Vertical splash screen: the Dafne character centered slightly
above the middle, generous cream background (#F5F2EA) with a very soft
olive-tinted radial glow behind her. Nothing else.
```

---

**Hechas (22 oct):** dafne-tranquila, las cuatro metáforas, hojas-rio, cft-lugar y cft-yo-compasivo. **Faltan:** íconos de los grupos, dafne-descansa, dafne-sin-conexion, icono-app y arranque.

**Prioridad original**, si quieres empezar por pocas: `dafne-tranquila`, las cuatro
metáforas, `cft-lugar`, `cft-yo-compasivo` y el `icono-app`.

---

## 6. Prácticas nuevas (22 oct, noche) · formato horizontal 2:1, 1600 × 800

Hoy tienen un dibujo vectorial provisional. Si quieres reemplazarlos:

**practica-sueno.png** · Dormir mejor
```
[STYLE BLOCK] A calm night scene: a soft crescent moon and a few tiny stars
over gentle olive hills, a small cozy cloud. Deep slate-blue sky. Sleepy,
peaceful, no people.
```

**practica-autocuidado.png** · Menú de autocuidado
```
[STYLE BLOCK] A warm clay mug of tea with soft steam on a small saucer, a tiny
plant with olive leaves beside it, a folded cream blanket. Cozy, simple,
inviting, no people.
```

**practica-pausa.png** · Pausa de autocompasión
```
[STYLE BLOCK] The little person [GENERIC PERSON] sitting quietly, eyes closed,
with a soft warm glow over the chest like a small heart of light. Gentle,
tender, calm. No hands visible (arms resting).
```

**practica-nutre.png** · Lo que me nutrió hoy
```
[STYLE BLOCK] A small olive sprout growing from soft soil in a cream clay pot,
a warm sun in the corner, a couple of water droplets. Growth, care, small
good things.
```

**practica-cuerpo.png** (opcional, 1024 × 1536, vertical) · Silueta para el mapa del cuerpo
```
[STYLE BLOCK] Front view of the little person [GENERIC PERSON] standing,
arms relaxed at the sides, plain cream body, full figure centered, no
clothes details, no shadow, on transparent background. Simple enough to
color regions on top of it.
```
(La silueta del mapa del cuerpo tiene zonas que se tocan y se colorean: si
haces esta imagen, yo dibujo las zonas encima, alineadas a ella.)

