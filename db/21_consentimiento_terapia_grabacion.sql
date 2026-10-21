-- ════════════════════════════════════════════════════════════════════════════
-- 21 · Consentimiento de terapia y autorización de grabación   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (21 oct 2026): tres documentos separados, cada uno con su
-- aceptación, su versión y su huella (paciente/textos.js):
--
--   terapia     Consentimiento informado para la psicoterapia (12 puntos).
--   grabacion   Autorización expresa para grabar y transcribir las sesiones,
--               la que promete el punto 9 del de terapia. Es voluntaria: sin
--               ella, la terapia sigue igual. Sin fila vigente = no autorizada.
--   evaluaciones, tareas, diario, chat
--               El consentimiento de la app (uno solo, guardado por módulo
--               como hasta ahora).
--
-- Retirar el de la app no toca el de terapia ni la grabación, y al revés.
-- Las funciones otorgar_consentimiento() y revocar_consentimiento() sirven
-- igual para los dos valores nuevos; la política de lectura ya deja ver al
-- paciente y a su terapeuta.
--
-- Para Dafne-terapeuta: "el paciente usa la app" son SOLO los cuatro módulos
-- de la app; terapia y grabacion se leen aparte (ver PLAN, "Abierto").
-- ════════════════════════════════════════════════════════════════════════════

alter type modulo_app add value if not exists 'terapia';
alter type modulo_app add value if not exists 'grabacion';
