# Prueba como terapeuta nuevo · apuntes

Fecha: 12 dic 2026 · Rama `rediseno-headspace` (con la cabecera, la navegación y
la portada nuevas) · En la computadora de desarrollo, sin conexión a la base.

## Cómo la hice

Me puse en el lugar de un terapeuta al que le dieron Dafne sin explicarle nada:
abrí la app desde cero, sin caso, y traté de hacer lo que haría en una primera
consulta. Datos ficticios: una paciente inventada de 29 años con ansiedad antes
de reuniones. Recorrí en computadora y revisé algunas pantallas en el teléfono.

**No pude probar** lo que necesita la base o una contraseña: el ingreso, la
verificación en dos pasos, la firma de confidencialidad, crear un paciente,
Enviar al paciente (tareas, resumen, evaluaciones) y la IA real. De la
verificación en dos pasos y del alta de paciente leí los textos en el código.

## 1. Bloqueos: se queda trabado o hace algo mal sin darse cuenta

1. **Mapa: los nodos nuevos aparecen uno encima del otro.** Creé dos nodos y en
   el lienzo solo se veía uno. "Conectar con…" pide tocar el otro nodo, que
   está tapado. Tocarlo en la lista de la izquierda no conecta. Solo se resuelve
   arrastrando el nodo de encima, y nada lo dice.
2. **Evaluar promete un botón que no existe.** Dice "al cierre de cada sesión,
   usa *Aplicar en consulta* y entrega la tablet al paciente", pero ese botón ya
   no está. El aviso de arriba dice lo contrario: "las responde el paciente en su
   app. Aquí solo se leen". Además, desde Evaluar no se puede mandar una
   evaluación: eso vive en Caso → Enviar al paciente. Esto se conecta con el
   enlace instantáneo que pediste.
3. **Puede trabajar en un caso que no se guarda.** Si cierra "Mis pacientes" sin
   elegir a nadie, queda en un "Caso sin nombre" que no está en la base. Puede
   escribir notas y armar el mapa, y nada se guarda solo. La pantalla Datos le
   asegura que "el caso se guarda solo en la base", y solo el indicador
   "Sin caso ●" de la cabecera lo delata.
4. **No encuentra cómo empezar con IA.** El aviso de Sesiones dice "toca
   *Analizar con IA*", pero el botón está al fondo, después del registro de la
   sesión, y se llama "Regenerar la red desde cero", con la advertencia
   "reemplaza la red actual". Al lado hay otro botón de IA, naranja ("Pedir
   recomendaciones"). Un terapeuta nuevo no sabe cuál usar, y el nombre del
   correcto asusta.

## 2. Confusión: entiende mal o duda

5. **Bienvenida.** Promete "10 pasos" y muestra 4. Usa jerga ("red idiográfica de
   intervención"). El botón principal es "Mis pacientes" cuando todavía no tiene
   ninguno; esperaría "Crear mi primer paciente". "Importar .json / .dafne" no le
   dice nada. No hay un caso de ejemplo para explorar ni un recorrido guiado.
6. **Nombre o seudónimo.** Al crear el paciente se piden por separado (la IA ve
   solo el seudónimo), pero en Datos hay un solo campo, "Nombre / Pseudónimo".
   No sabe cuál poner, y eso tiene consecuencias de privacidad.
7. **Campo "Terapeuta"** para escribir su propio nombre, aunque ya entró con su
   cuenta.
8. **El editor de nodo pide demasiado y se repite.** "Dimensión EEMM" y "Tipo de
   nodo" se pisan (Afecto con Emoción, Conducta abierta con Conducta). Todo nodo
   nuevo nace como "Afecto · Emoción": "Evita hablar en público" quedó guardado
   como emoción. Aparecen a la vez el rol funcional, el proceso meta-evolutivo,
   la descripción, la función, la evidencia y doce casillas de kernels.
9. **Relación.** No se entiende la diferencia entre "Fuerza" y "Confianza
   clínica 1-5".
10. **Formulación.** No queda claro qué hace "Actualizar análisis" y qué hace
    "Borrador desde red". El panel de la derecha es una tabla de métricas, y
    muestra la fórmula del puntaje de perturbación ("Impacto×2 + accesibilidad +
    …"). Hay referencias que un terapeuta nuevo no tiene ("paso 5 del PBT",
    "el libro").
11. **Plan.** Hay tres botones (Generar protocolos base, Regenerar, Imprimir).
    Las instrucciones hablan de "Diagrama de procesos" y "Regenerar plan", que no
    se llaman así en pantalla.
12. **Nombres viejos en los textos de ayuda:** "Pestaña DAFNE", "Paciente →
    Historia clínica", "Diagrama de procesos", "Ciclos".
13. **GPS: dos versiones distintas.** Sesiones dice "lo responde en la tablet al
    cierre de la sesión" y Evaluar dice "en su app".
14. **Mensaje de IA no disponible.** "Avisa a Landa" y "la clave se configura en
    el servidor": técnico, y otros terapeutas no saben quién es Landa.
15. **Verificación en dos pasos desde el teléfono** (leído en el código). Si
    entra a Dafne desde el teléfono, no puede escanear el QR que aparece en ese
    mismo teléfono. La clave para escribir a mano está, pero sin botón para
    copiarla ni una indicación para ese caso.

## 3. Fricción: lo logra, pero cuesta

16. **Sesión nueva.** La fecha viene vacía (no propone hoy). El estado es
    "Realizada" aunque la sesión esté vacía; por eso la portada nueva contó
    "1 sesión" en un caso vacío (error mío, lo corrijo). El selector sigue
    diciendo "Sesión 1 · en blanco" después de escribir.
17. **Dos botones Guardar** (cabecera y Sesiones), aunque el caso se guarda solo.
18. **Botones peligrosos a la vista:** "Eliminar sesión" en rojo dentro del
    registro, "Reiniciar caso" junto a "Empezar con notas" y "Eliminar" junto a
    "Conectar con…".
19. **Datos es una página larguísima:** identificación, representante,
    emergencia, acciones rápidas, el consejo de "¿primera vez?" al final y
    después el muro de los 10 pasos.
20. **Avisos en franja verde oscura** ("Paso 1 de 6…") que quedaron del diseño
    viejo. En el teléfono ocupan casi un cuarto de la pantalla.
21. **Al cambiar de sección se conserva el desplazamiento.** En el teléfono,
    Sesiones abrió a media página, sin la caja de notas a la vista (error mío,
    lo corrijo).
22. **Antes del ingreso** se ve un instante la app detrás.
23. **Mapa vacío:** el lienzo queda en blanco, sin nada en el centro. La ayuda
    está en los paneles laterales, en letra chica y repetida a los dos lados.

## 4. Lo que funciona

- La portada nueva orienta: "Siguiente paso" lleva al lugar correcto.
- Al crear un nodo, el nombre queda seleccionado para escribir encima.
- La explicación de qué es un bucle es clara.
- Crear una relación muestra "A → B" antes de confirmar.
- Sin IA, el aviso no rompe nada y el resto sigue funcionando.

## Para completar la prueba

Lo que no pude probar conviene verlo con una persona real: que uno de los
pasantes haga el recorrido con una cuenta de prueba, sin ayuda, pensando en voz
alta, mientras tú o yo tomamos nota.
