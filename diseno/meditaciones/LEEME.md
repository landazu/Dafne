# Meditaciones guiadas de Dafne

Decisiones de David (7 nov 2026):

- Audios propios, no YouTube. Guiones originales de EJE basados en prácticas de
  MBCT, MiCBT, ACT y CFT (las técnicas son libres; el texto de los libros no).
- **Cada meditación tiene una sola voz**; el paciente no elige. Se **alternan**
  dos voces de ElevenLabs:
  - **David Landa Meditation**: la voz de David, remezclada para meditación.
  - **Sati - Meditation**: voz diseñada (mujer, cálida, tono medio-bajo), no es
    de una persona real.
- La ficha de cada meditación dice cuál es la voz y que está hecha con IA.

## Cómo se hace una

1. Guion en `NN_nombre.md`: fragmentos cortos con la pausa después de cada uno.
2. Un clip por fragmento con la voz que toca (una toma, modelo `eleven_v4`).
3. Clips en `NN_nombre_clips/01.mp3…` y se arma con los silencios:
   `swift armar_meditacion.swift NN_nombre_clips NN_nombre.m4a "pausas,separadas,por,coma"`
4. Copiar el `.m4a` a `paciente/meditaciones/`, agregarla en
   `paciente/meditaciones.js` (con su `voz`) y su clave en
   `supabase/functions/dafne-entender/index.ts` (RECURSOS), y volver a subir la función.

## Catálogo

| # | Meditación | Base | Voz | Duración |
|---|---|---|---|---|
| 01 | Espacio de respiración en tres pasos | MBCT | David | 3:45 |
| 02 | Echar el ancla (también en la contención de crisis, nivel 1) | ACT | Sati | 3:37 |
| 03 | Respiración de ritmo tranquilizador | CFT | David | por hacer |
| 04 | Escaneo corporal breve | MBCT | Sati | por hacer |
| 05 | Sonidos y pensamientos | MBCT | David | por hacer |
| 06 | Escaneo para dormir | MBCT | Sati | por hacer |
