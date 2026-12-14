# Podcast · Dafne para terapeutas

Guion para leer en voz alta. Calculado para unos 10 minutos. Las pausas están marcadas con saltos de párrafo; lo que va entre [corchetes] es indicación, no se lee.

---

## Apertura

Voy a contarles qué es Dafne hoy, a finales de octubre de 2026. No lo que quiero que sea. Lo que es, lo que ya hace, y lo que todavía no.

Dafne es una herramienta que hice para trabajar como terapeuta. Tiene dos caras. Una para mí, la de terapeuta. Otra para el paciente. Hoy hablo de la mía.

Y empiezo por la pregunta que me hago antes de usar cualquier cosa con datos clínicos. ¿Dónde están los datos y quién los puede ver?

## Primero, la puerta

Para entrar a Dafne pongo mi correo, mi contraseña y un código de seis dígitos que cambia cada treinta segundos. Contraseña y código. Las dos cosas, siempre.

La sesión se queda abierta, porque no quiero reescribir todo cada vez que cierro el navegador. Pero si pasan dos horas sin que la use, me la pide otra vez. Dos horas. Lo decidí así, ni más ni menos.

Y cada terapeuta ve solo a sus pacientes. No es una promesa de la interfaz. Es una regla dentro de la base de datos. Aunque alguien quisiera mirar donde no le toca, la base no se lo entrega.

Hay un detalle que me importa mucho. Cuando le pido ayuda a la inteligencia artificial, el nombre real del paciente no viaja. Viaja un código. Y si en la transcripción aparece la mamá, el jefe, la ex pareja, esos nombres también se tapan antes de salir y se vuelven a poner cuando la respuesta regresa. La relación entre el código y el nombre real vive en un solo lugar. En ningún otro.

## El caso, entero

Cada paciente tiene su caso, y el caso vive en la nube, no en mi computadora. Se guarda solo cada cinco segundos. Si lo abro en dos dispositivos y edito en los dos, la aplicación no deja que uno pise al otro: me avisa, me muestra el conflicto y yo decido.

Dentro del caso está lo que uso para pensar. El diagrama ARF, que es el análisis de red funcional: nodos, relaciones, el ciclo que mantiene el problema. La matriz EEMM. La formulación con sus objetivos. El plan de tratamiento. Una biblioteca de kernels, que son las intervenciones concretas, ligadas a cada nodo.

Las sesiones, una por una, con sus notas. Las medidas del Método EJE: el pulso al final de cada sesión, RUMBO, la batería MAPA, las compuertas. Y la historia clínica, con doce secciones y casi cien campos.

¿Y qué hace la inteligencia artificial ahí? Le doy la transcripción de una sesión y me devuelve un caso armado: los nodos, las relaciones, la formulación, un resumen de la sesión, notas para supervisión. Yo lo reviso. Siempre lo reviso. Es un borrador, no un diagnóstico.

Hay una skill, que se llama también Dafne, para hacer eso mismo desde Claude. Y desde la versión 1.3 produce también la historia clínica, como un archivo aparte.

## El error que me costó datos

Les cuento un tropiezo, porque sirve.

Grabé una sesión. Mientras tanto fui anotando los datos personales del paciente en Dafne. Después usé la skill, generé el archivo, lo cargué... y se borró todo lo que había escrito. Los datos personales, mis notas. Se pusieron las del archivo.

Qué había pasado. Abrir un archivo reemplazaba el caso completo. No sumaba. Reemplazaba.

Ahora, si abro un archivo con un paciente en pantalla, la aplicación pregunta. Combinar o abrir aparte. Combinar conserva lo que yo escribí, y del archivo toma solo lo que me falta. Si ya tenía una red, la guarda como versión antes de cambiarla. Perdón, no. Antes de cambiarla pregunta, y después la guarda. Primero pregunta.

## Lo que le mando al paciente

Esta es la parte que más me gusta, porque Dafne deja de ser solo mi cuaderno.

Puedo mandarle tareas. Del catálogo, o escritas por mí, o guías de un kernel que la inteligencia artificial redacta con el lenguaje del paciente y yo corrijo. La tarea puede ir ligada a un nodo del mapa.

Puedo leer lo que el paciente me entregó. Lo que me entregó. No su diario ni su chat con Dafne. Eso es de él, y yo no lo veo. Una regla simple: cada dato tiene un solo dueño.

Le puedo mandar cuestionarios, hoy el PHQ-9 y el GAD-7. El puntaje lo calcula la base, no yo. Puedo escribirle el resumen de la sesión: la IA hace el borrador, yo lo leo, lo ajusto y lo firmo, y desde ese momento queda congelado. Y puedo compartirle su propio mapa, para que vea cómo lo estamos entendiendo.

Cuando hay algo nuevo, al paciente le llega un correo. Discreto. Dice que hay algo nuevo, nada más. No dice qué, no dice de quién, no dice la palabra terapia. Y a lo más uno cada seis horas, aunque yo mande diez cosas.

## Las alertas

El paciente puede dejar una señal de riesgo, en una evaluación, en el diario, en el chat. Yo no veo lo que escribió. Solo veo que hubo una señal, de qué nivel y cuándo.

Y me llega un correo al momento. Tampoco lleva el nombre. Dice que hay una alerta sin revisar y me manda al panel. Ahí la marco como vista, cuando ya la leí, o como atendida, cuando ya actué. Queda registrado quién y cuándo.

Una aclaración honesta. Una alerta no es una llamada de emergencia. Es un aviso. Si me preocupa, llamo yo.

## Lo que falta

Ahora lo que no está. Porque un resumen que solo cuenta lo bueno no es un resumen.

Dafne todavía vive en un entorno de pruebas. No la he subido a producción. Aún no me atrevo, y tiene sentido: primero tiene que pasar lo que falta.

Falta que la propia base de datos exija el segundo factor. Hoy lo exige la pantalla de acceso y lo exige la función de inteligencia artificial, pero la base todavía no. Falta una protección extra para que un resumen firmado no se pueda editar ni por la puerta de atrás. Falta activar la revisión de contraseñas filtradas. Falta cambiar una clave vieja.

Del lado clínico. El botón de crisis que se está construyendo en la app del paciente necesita su otra mitad aquí: un resumen corto de la crisis en el panel de alertas, y el contacto de urgencia de cada paciente. Y tengo que decidir qué pasa si una alerta nadie la lee a tiempo. Esa decisión es mía, y todavía no la tomo.

Faltan RUMBO y MAPA para que los conteste el paciente en su celular, con sus gráficas. Faltan más pruebas en el catálogo, revisando licencias. Faltan tareas que se repitan solas. Que el paciente pueda decir "no quiero correos". Exigir que haya consentimiento antes de transcribir una grabación. Un panel de límites por paciente. Pantallas para administrar un equipo. Poder eliminar un paciente de verdad.

Y dos cosas muy concretas, esta misma semana. Poner la clave de la inteligencia artificial en el lugar correcto, para que la historia clínica se genere desde el botón sin cortarse. Y pasar los correos de acceso a mi propio dominio, para que no salgan con un remitente genérico.

## Cierre

Dafne no decide por mí. No diagnostica. No lee lo que el paciente no me quiso mostrar. Ordena, propone, avisa y deja registro.

Lo demás sigue siendo la sesión. Una persona frente a otra. Solo eso.
